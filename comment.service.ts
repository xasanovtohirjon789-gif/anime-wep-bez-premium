import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Comment, Review, CreateCommentRequest, CreateReviewRequest, CommentStatus } from '../../shared/types';
import { DbUtil, Logger, CacheUtil, ValidatorUtil } from '../../shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import * as axios from 'axios';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class CommentService {
  private pool: postgres.Pool;
  private redisClient: redis.RedisClient;
  private moderationServiceUrl = process.env.ADMIN_SERVICE_URL || 'http://localhost:3004';

  constructor() {
    this.pool = new postgres.Pool({
      connectionString: process.env.DATABASE_URL
    });

    this.redisClient = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });

    this.redisClient.on('error', (err) => Logger.error('Redis error', err));
  }

  async createComment(userId: string, episodeId: string, content: string): Promise<Comment> {
    if (!content || content.trim().length === 0) {
      throw new BadRequestException('Comment content cannot be empty');
    }

    if (content.length > 5000) {
      throw new BadRequestException('Comment is too long (max 5000 characters)');
    }

    const commentId = DbUtil.generateId('cmt_');
    const now = new Date();

    try {
      // Check if content contains spam or inappropriate language
      const isToxic = await this.checkContentSafety(content);
      const status = isToxic ? CommentStatus.SHADOW_BANNED : CommentStatus.ACTIVE;

      const result = await this.pool.query(
        `INSERT INTO comments (id, user_id, episode_id, content, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [commentId, userId, episodeId, content, status, now, now]
      );

      const comment = this.mapComment(result.rows[0]);

      // Invalidate cache
      await this.invalidateEpisodeCommentsCache(episodeId);

      Logger.info(`Comment created: ${commentId}`);
      return comment;
    } catch (error) {
      Logger.error('Comment creation error', error);
      throw new BadRequestException('Failed to create comment');
    }
  }

  async getComments(episodeId: string, limit: number = 50, offset: number = 0): Promise<{ data: Comment[]; total: number }> {
    const cacheKey = CacheUtil.generateKey('comments', episodeId, `limit_${limit}`, `offset_${offset}`);
    const cached = await this.getFromCache<{ data: Comment[]; total: number }>(cacheKey);
    if (cached) return cached;

    try {
      const countResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM comments WHERE episode_id = $1 AND status != $2',
        [episodeId, CommentStatus.REMOVED]
      );

      const result = await this.pool.query(
        `SELECT * FROM comments WHERE episode_id = $1 AND status != $2
         ORDER BY likes_count DESC, created_at DESC
         LIMIT $3 OFFSET $4`,
        [episodeId, CommentStatus.REMOVED, limit, offset]
      );

      const data = result.rows.map(row => this.mapComment(row));
      const total = parseInt(countResult.rows[0].count, 10);
      const response = { data, total };

      await this.setCache(cacheKey, response, CacheUtil.getTtl('medium'));
      return response;
    } catch (error) {
      Logger.error(`Error getting comments for episode ${episodeId}`, error);
      return { data: [], total: 0 };
    }
  }

  async updateComment(commentId: string, userId: string, content: string): Promise<Comment> {
    const comment = await this.findCommentById(commentId);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.user_id !== userId) {
      throw new ForbiddenException('Cannot update comment of another user');
    }

    if (content.length > 5000) {
      throw new BadRequestException('Comment is too long (max 5000 characters)');
    }

    try {
      const isToxic = await this.checkContentSafety(content);
      const status = isToxic ? CommentStatus.SHADOW_BANNED : CommentStatus.ACTIVE;

      const result = await this.pool.query(
        `UPDATE comments SET content = $1, status = $2, updated_at = $3 WHERE id = $4 RETURNING *`,
        [content, status, new Date(), commentId]
      );

      const updatedComment = this.mapComment(result.rows[0]);
      await this.invalidateEpisodeCommentsCache(comment.episode_id);

      Logger.info(`Comment updated: ${commentId}`);
      return updatedComment;
    } catch (error) {
      Logger.error(`Error updating comment ${commentId}`, error);
      throw new BadRequestException('Failed to update comment');
    }
  }

  async deleteComment(commentId: string, userId: string): Promise<boolean> {
    const comment = await this.findCommentById(commentId);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.user_id !== userId) {
      throw new ForbiddenException('Cannot delete comment of another user');
    }

    try {
      await this.pool.query(
        'UPDATE comments SET deleted_at = $1 WHERE id = $2',
        [new Date(), commentId]
      );

      await this.invalidateEpisodeCommentsCache(comment.episode_id);
      Logger.info(`Comment deleted: ${commentId}`);
      return true;
    } catch (error) {
      Logger.error(`Error deleting comment ${commentId}`, error);
      return false;
    }
  }

  async likeComment(commentId: string, userId: string): Promise<number> {
    const comment = await this.findCommentById(commentId);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    try {
      const result = await this.pool.query(
        `INSERT INTO comment_likes (id, comment_id, user_id, created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [DbUtil.generateId('like_'), commentId, userId, new Date()]
      );

      if (result.rows.length > 0) {
        await this.pool.query(
          'UPDATE comments SET likes_count = likes_count + 1 WHERE id = $1',
          [commentId]
        );

        const updated = await this.findCommentById(commentId);
        await this.invalidateEpisodeCommentsCache(comment.episode_id);

        return updated?.likes_count || 0;
      }

      return comment.likes_count;
    } catch (error) {
      Logger.error(`Error liking comment ${commentId}`, error);
      throw new BadRequestException('Failed to like comment');
    }
  }

  async unlikeComment(commentId: string, userId: string): Promise<number> {
    const comment = await this.findCommentById(commentId);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    try {
      const result = await this.pool.query(
        'DELETE FROM comment_likes WHERE comment_id = $1 AND user_id = $2 RETURNING id',
        [commentId, userId]
      );

      if (result.rows.length > 0) {
        await this.pool.query(
          'UPDATE comments SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1',
          [commentId]
        );

        const updated = await this.findCommentById(commentId);
        await this.invalidateEpisodeCommentsCache(comment.episode_id);

        return updated?.likes_count || 0;
      }

      return comment.likes_count;
    } catch (error) {
      Logger.error(`Error unliking comment ${commentId}`, error);
      throw new BadRequestException('Failed to unlike comment');
    }
  }

  async createReview(userId: string, animeId: string, rating: number, title: string, content: string): Promise<Review> {
    if (rating < 1 || rating > 10) {
      throw new BadRequestException('Rating must be between 1 and 10');
    }

    if (!title || title.trim().length === 0) {
      throw new BadRequestException('Review title cannot be empty');
    }

    if (!content || content.trim().length === 0) {
      throw new BadRequestException('Review content cannot be empty');
    }

    const reviewId = DbUtil.generateId('rev_');
    const now = new Date();

    try {
      const result = await this.pool.query(
        `INSERT INTO reviews (id, user_id, anime_id, rating, title, content, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [reviewId, userId, animeId, rating, title, content, now, now]
      );

      const review = this.mapReview(result.rows[0]);
      await this.invalidateAnimeReviewsCache(animeId);

      Logger.info(`Review created: ${reviewId}`);
      return review;
    } catch (error) {
      Logger.error('Review creation error', error);
      throw new BadRequestException('Failed to create review');
    }
  }

  async getReviews(animeId: string, limit: number = 20, offset: number = 0): Promise<{ data: Review[]; total: number }> {
    const cacheKey = CacheUtil.generateKey('reviews', animeId, `limit_${limit}`, `offset_${offset}`);
    const cached = await this.getFromCache<{ data: Review[]; total: number }>(cacheKey);
    if (cached) return cached;

    try {
      const countResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM reviews WHERE anime_id = $1 AND deleted_at IS NULL',
        [animeId]
      );

      const result = await this.pool.query(
        `SELECT * FROM reviews WHERE anime_id = $1 AND deleted_at IS NULL
         ORDER BY likes_count DESC, created_at DESC
         LIMIT $2 OFFSET $3`,
        [animeId, limit, offset]
      );

      const data = result.rows.map(row => this.mapReview(row));
      const total = parseInt(countResult.rows[0].count, 10);
      const response = { data, total };

      await this.setCache(cacheKey, response, CacheUtil.getTtl('medium'));
      return response;
    } catch (error) {
      Logger.error(`Error getting reviews for anime ${animeId}`, error);
      return { data: [], total: 0 };
    }
  }

  async updateReview(reviewId: string, userId: string, updates: Partial<Review>): Promise<Review> {
    const review = await this.findReviewById(reviewId);
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.user_id !== userId) {
      throw new ForbiddenException('Cannot update review of another user');
    }

    const allowedFields = ['rating', 'title', 'content'];
    const updateFields: string[] = [];
    const updateValues: any[] = [];
    let paramCount = 1;

    for (const field of allowedFields) {
      if (field in updates && updates[field as keyof Review] !== undefined) {
        updateFields.push(`${field} = $${paramCount}`);
        updateValues.push(updates[field as keyof Review]);
        paramCount++;
      }
    }

    if (updateFields.length === 0) {
      return review;
    }

    updateFields.push(`updated_at = $${paramCount}`);
    updateValues.push(new Date());
    updateValues.push(reviewId);

    try {
      const result = await this.pool.query(
        `UPDATE reviews SET ${updateFields.join(', ')} WHERE id = $${paramCount + 1} RETURNING *`,
        updateValues
      );

      const updatedReview = this.mapReview(result.rows[0]);
      await this.invalidateAnimeReviewsCache(review.anime_id);

      Logger.info(`Review updated: ${reviewId}`);
      return updatedReview;
    } catch (error) {
      Logger.error(`Error updating review ${reviewId}`, error);
      throw new BadRequestException('Failed to update review');
    }
  }

  async deleteReview(reviewId: string, userId: string): Promise<boolean> {
    const review = await this.findReviewById(reviewId);
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.user_id !== userId) {
      throw new ForbiddenException('Cannot delete review of another user');
    }

    try {
      await this.pool.query(
        'UPDATE reviews SET deleted_at = $1 WHERE id = $2',
        [new Date(), reviewId]
      );

      await this.invalidateAnimeReviewsCache(review.anime_id);
      Logger.info(`Review deleted: ${reviewId}`);
      return true;
    } catch (error) {
      Logger.error(`Error deleting review ${reviewId}`, error);
      return false;
    }
  }

  private async checkContentSafety(content: string): Promise<boolean> {
    try {
      const response = await axios.default.post(
        `${this.moderationServiceUrl}/api/admin/moderation/check-content`,
        { content }
      );
      return response.data.data.isToxic;
    } catch (error) {
      Logger.error('Content safety check error', error);
      return false;
    }
  }

  private async findCommentById(id: string): Promise<Comment | null> {
    try {
      const result = await this.pool.query('SELECT * FROM comments WHERE id = $1', [id]);
      return result.rows[0] ? this.mapComment(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error finding comment ${id}`, error);
      return null;
    }
  }

  private async findReviewById(id: string): Promise<Review | null> {
    try {
      const result = await this.pool.query('SELECT * FROM reviews WHERE id = $1', [id]);
      return result.rows[0] ? this.mapReview(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error finding review ${id}`, error);
      return null;
    }
  }

  private mapComment(row: any): Comment {
    return {
      id: row.id,
      user_id: row.user_id,
      episode_id: row.episode_id,
      content: row.content,
      status: row.status,
      likes_count: row.likes_count,
      replies_count: row.replies_count,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at
    };
  }

  private mapReview(row: any): Review {
    return {
      id: row.id,
      user_id: row.user_id,
      anime_id: row.anime_id,
      rating: row.rating,
      title: row.title,
      content: row.content,
      likes_count: row.likes_count,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at
    };
  }

  private async invalidateEpisodeCommentsCache(episodeId: string): Promise<void> {
    const pattern = CacheUtil.generateKey('comments', episodeId, '*');
    await this.deleteCache(pattern);
  }

  private async invalidateAnimeReviewsCache(animeId: string): Promise<void> {
    const pattern = CacheUtil.generateKey('reviews', animeId, '*');
    await this.deleteCache(pattern);
  }

  private async getFromCache<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redisClient.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      return null;
    }
  }

  private async setCache(key: string, value: any, ttlSeconds: number): Promise<void> {
    try {
      await this.redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch (error) {
      Logger.error(`Error setting cache for key ${key}`, error);
    }
  }

  private async deleteCache(key: string): Promise<void> {
    try {
      await this.redisClient.del(key);
    } catch (error) {
      Logger.error(`Error deleting cache for key ${key}`, error);
    }
  }
}
