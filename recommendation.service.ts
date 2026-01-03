import { Injectable } from '@nestjs/common';
import { Recommendation, UserPreferences } from '../../shared/types';
import { Logger, CacheUtil } from '../../shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import * as tf from '@tensorflow/tfjs';

@Injectable()
export class RecommendationService {
  private pool: postgres.Pool;
  private redisClient: redis.RedisClient;

  constructor() {
    this.pool = new postgres.Pool({
      connectionString: process.env.DATABASE_URL
    });

    this.redisClient = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });

    this.redisClient.on('error', (err) => Logger.error('Redis error', err));
  }

  async getRecommendations(userId: string, limit: number = 20): Promise<Recommendation[]> {
    const cacheKey = CacheUtil.generateKey('recommendations', userId);
    const cached = await this.getFromCache<Recommendation[]>(cacheKey);
    if (cached) return cached;

    try {
      const recommendations = await Promise.all([
        this.getCollaborativeFiltering(userId, limit / 2),
        this.getContentBased(userId, limit / 2)
      ]);

      const merged = this.mergeAndRankRecommendations([
        ...recommendations[0],
        ...recommendations[1]
      ]);

      await this.setCache(cacheKey, merged, CacheUtil.getTtl('medium'));
      return merged;
    } catch (error) {
      Logger.error(`Error getting recommendations for user ${userId}`, error);
      return [];
    }
  }

  async getCollaborativeFiltering(userId: string, limit: number = 20): Promise<Recommendation[]> {
    try {
      const userPreferences = await this.getUserPreferences(userId);
      if (!userPreferences) return [];

      const similarUsers = await this.findSimilarUsers(userId, 10);
      if (similarUsers.length === 0) return [];

      const result = await this.pool.query(
        `SELECT a.id, a.title, COUNT(*) as watch_count, AVG(wr.rating) as avg_rating
         FROM anime a
         JOIN watch_history wh ON a.id = wh.anime_id
         LEFT JOIN watch_ratings wr ON a.id = wr.anime_id
         WHERE wh.user_id = ANY($1)
         AND a.id NOT IN (
           SELECT anime_id FROM watch_history WHERE user_id = $2
         )
         GROUP BY a.id, a.title
         ORDER BY watch_count DESC, avg_rating DESC
         LIMIT $3`,
        [similarUsers.map(u => u.user_id), userId, limit]
      );

      return result.rows.map(row => ({
        anime_id: row.id,
        title: row.title,
        score: (row.watch_count * 0.6 + (row.avg_rating || 0) * 0.4),
        reason: 'collaborative' as const
      }));
    } catch (error) {
      Logger.error('Collaborative filtering error', error);
      return [];
    }
  }

  async getContentBased(userId: string, limit: number = 20): Promise<Recommendation[]> {
    try {
      const userPreferences = await this.getUserPreferences(userId);
      if (!userPreferences) return [];

      const result = await this.pool.query(
        `SELECT a.id, a.title, 
         (
           SELECT COUNT(*) FROM UNNEST(a.genres) g 
           WHERE g = ANY($2)
         ) * 0.4 +
         (
           SELECT COUNT(*) FROM UNNEST(a.tags) t 
           WHERE t = ANY($3)
         ) * 0.3 +
         a.rating * 0.3 as relevance_score
         FROM anime a
         WHERE a.id NOT IN (
           SELECT anime_id FROM watch_history WHERE user_id = $1
         )
         AND a.deleted_at IS NULL
         ORDER BY relevance_score DESC
         LIMIT $4`,
        [userId, userPreferences.favorite_genres, userPreferences.favorite_tags, limit]
      );

      return result.rows.map(row => ({
        anime_id: row.id,
        title: row.title,
        score: row.relevance_score,
        reason: 'content_based' as const
      }));
    } catch (error) {
      Logger.error('Content-based filtering error', error);
      return [];
    }
  }

  async getTrending(limit: number = 20): Promise<Recommendation[]> {
    try {
      const week_ago = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const result = await this.pool.query(
        `SELECT a.id, a.title, COUNT(wh.id) as view_count
         FROM anime a
         LEFT JOIN watch_history wh ON a.id = wh.anime_id AND wh.last_watched > $1
         WHERE a.deleted_at IS NULL
         GROUP BY a.id, a.title
         ORDER BY view_count DESC
         LIMIT $2`,
        [week_ago, limit]
      );

      return result.rows.map(row => ({
        anime_id: row.id,
        title: row.title,
        score: row.view_count,
        reason: 'trending' as const
      }));
    } catch (error) {
      Logger.error('Trending recommendations error', error);
      return [];
    }
  }

  async getUserPreferences(userId: string): Promise<UserPreferences | null> {
    const cacheKey = CacheUtil.generateKey('user_preferences', userId);
    const cached = await this.getFromCache<UserPreferences>(cacheKey);
    if (cached) return cached;

    try {
      const watchHistoryResult = await this.pool.query(
        `SELECT a.genres, a.tags, wr.rating
         FROM watch_history wh
         JOIN anime a ON wh.anime_id = a.id
         LEFT JOIN watch_ratings wr ON a.id = wr.anime_id AND wr.user_id = $1
         WHERE wh.user_id = $1
         LIMIT 100`,
        [userId]
      );

      if (watchHistoryResult.rows.length === 0) {
        return null;
      }

      const allGenres = new Set<string>();
      const allTags = new Set<string>();
      let totalRating = 0;
      let ratingCount = 0;

      for (const row of watchHistoryResult.rows) {
        (row.genres || []).forEach((g: string) => allGenres.add(g));
        (row.tags || []).forEach((t: string) => allTags.add(t));
        if (row.rating) {
          totalRating += row.rating;
          ratingCount++;
        }
      }

      const watchTimeResult = await this.pool.query(
        'SELECT SUM(e.duration) as total_duration FROM watch_history wh JOIN episodes e ON wh.episode_id = e.id WHERE wh.user_id = $1',
        [userId]
      );

      const preferences: UserPreferences = {
        user_id: userId,
        favorite_genres: Array.from(allGenres),
        favorite_tags: Array.from(allTags),
        average_rating: ratingCount > 0 ? totalRating / ratingCount : 0,
        watched_anime_count: watchHistoryResult.rows.length,
        estimated_watch_time: watchTimeResult.rows[0]?.total_duration || 0
      };

      await this.setCache(cacheKey, preferences, CacheUtil.getTtl('long'));
      return preferences;
    } catch (error) {
      Logger.error(`Error getting user preferences for ${userId}`, error);
      return null;
    }
  }

  private async findSimilarUsers(userId: string, limit: number = 10): Promise<Array<{ user_id: string; similarity: number }>> {
    try {
      const userGenres = await this.pool.query(
        `SELECT DISTINCT UNNEST(a.genres) as genre
         FROM watch_history wh
         JOIN anime a ON wh.anime_id = a.id
         WHERE wh.user_id = $1`,
        [userId]
      );

      const genres = userGenres.rows.map(r => r.genre);

      if (genres.length === 0) return [];

      const result = await this.pool.query(
        `SELECT wh.user_id, 
         COUNT(*) as common_watches,
         (
           SELECT COUNT(DISTINCT UNNEST(a2.genres))
           FROM watch_history wh2
           JOIN anime a2 ON wh2.anime_id = a2.id
           WHERE wh2.user_id = wh.user_id
           AND a2.genres && $2::text[]
         ) as genre_match
         FROM watch_history wh
         JOIN anime a ON wh.anime_id = a.id
         WHERE a.genres && $2::text[]
         AND wh.user_id != $1
         GROUP BY wh.user_id
         ORDER BY genre_match DESC, common_watches DESC
         LIMIT $3`,
        [userId, genres, limit]
      );

      return result.rows.map(row => ({
        user_id: row.user_id,
        similarity: row.genre_match
      }));
    } catch (error) {
      Logger.error(`Error finding similar users for ${userId}`, error);
      return [];
    }
  }

  private mergeAndRankRecommendations(recommendations: Recommendation[]): Recommendation[] {
    const seen = new Set<string>();
    const merged: Record<string, Recommendation> = {};

    for (const rec of recommendations) {
      if (!merged[rec.anime_id]) {
        merged[rec.anime_id] = rec;
      } else {
        const existing = merged[rec.anime_id];
        existing.score = (existing.score + rec.score) / 2;
      }
    }

    return Object.values(merged)
      .sort((a, b) => b.score - a.score);
  }

  async trackInteraction(userId: string, animeId: string, interactionType: 'view' | 'rate' | 'review'): Promise<void> {
    try {
      const preferences = await this.getUserPreferences(userId);
      if (preferences) {
        await this.setCache(
          CacheUtil.generateKey('user_preferences', userId),
          preferences,
          0
        );
      }
    } catch (error) {
      Logger.error(`Error tracking interaction for user ${userId}`, error);
    }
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
      if (ttlSeconds === 0) {
        await this.redisClient.del(key);
      } else {
        await this.redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
      }
    } catch (error) {
      Logger.error(`Error setting cache for key ${key}`, error);
    }
  }
}
