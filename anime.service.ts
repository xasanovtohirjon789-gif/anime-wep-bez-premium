import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Anime, CreateAnimeRequest, AnimeSearchQuery, AnimeStatus } from '../../shared/types';
import { DbUtil, FileUtil, StringUtil, Logger, CacheUtil } from '../../shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import { Client as ElasticsearchClient } from '@elastic/elasticsearch';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs/promises';
import * as path from 'path';

@Injectable()
export class AnimeService {
  private pool: postgres.Pool;
  private redisClient: redis.RedisClient;
  private elasticsearchClient: ElasticsearchClient;
  private animeStoragePath = process.env.ANIME_STORAGE_PATH || '/anime_storage';

  constructor() {
    this.pool = new postgres.Pool({
      connectionString: process.env.DATABASE_URL
    });

    this.redisClient = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });

    this.elasticsearchClient = new ElasticsearchClient({
      node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200'
    });

    this.redisClient.on('error', (err) => Logger.error('Redis error', err));
  }

  async create(createAnimeRequest: CreateAnimeRequest): Promise<Anime> {
    const animeId = DbUtil.generateId('anime_');
    const slug = FileUtil.generateSlug(createAnimeRequest.title);
    const now = new Date();

    try {
      await this.createAnimeFolder(slug);

      const result = await this.pool.query(
        `INSERT INTO anime (
          id, slug, title, english_title, description, status, 
          total_episodes, released_year, genres, tags, author, studio, 
          is_premium_locked, rating, rating_count, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        RETURNING *`,
        [
          animeId, slug, createAnimeRequest.title, createAnimeRequest.english_title,
          createAnimeRequest.description, createAnimeRequest.status,
          createAnimeRequest.total_episodes, createAnimeRequest.released_year,
          JSON.stringify(createAnimeRequest.genres), JSON.stringify(createAnimeRequest.tags),
          createAnimeRequest.author, createAnimeRequest.studio,
          createAnimeRequest.is_premium_locked || false, 0, 0, now, now
        ]
      );

      const anime = this.mapAnime(result.rows[0]);

      await this.indexAnime(anime);
      await this.cacheAnime(anime);

      Logger.info(`Anime created: ${anime.title} (${animeId})`);
      return anime;
    } catch (error) {
      Logger.error('Anime creation error', error);
      throw new BadRequestException('Failed to create anime');
    }
  }

  async findById(id: string): Promise<Anime | null> {
    const cached = await this.getFromCache<Anime>(`anime:${id}`);
    if (cached) return cached;

    try {
      const result = await this.pool.query('SELECT * FROM anime WHERE id = $1', [id]);
      if (!result.rows[0]) return null;

      const anime = this.mapAnime(result.rows[0]);
      await this.cacheAnime(anime);
      return anime;
    } catch (error) {
      Logger.error(`Error finding anime ${id}`, error);
      return null;
    }
  }

  async findBySlug(slug: string): Promise<Anime | null> {
    try {
      const result = await this.pool.query('SELECT * FROM anime WHERE slug = $1', [slug]);
      return result.rows[0] ? this.mapAnime(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error finding anime by slug ${slug}`, error);
      return null;
    }
  }

  async search(query: AnimeSearchQuery): Promise<{ data: Anime[]; total: number }> {
    const page = query.page || 1;
    const limit = Math.min(query.limit || 20, 100);
    const offset = (page - 1) * limit;

    try {
      const searchBody: any = {
        query: {
          bool: {
            must: [],
            filter: []
          }
        },
        from: offset,
        size: limit,
        sort: this.getSortClause(query.sort_by)
      };

      if (query.q) {
        searchBody.query.bool.must.push({
          multi_match: {
            query: query.q,
            fields: ['title^2', 'english_title', 'description'],
            fuzziness: 'AUTO'
          }
        });
      }

      if (query.genres && query.genres.length > 0) {
        searchBody.query.bool.filter.push({
          terms: { 'genres.keyword': query.genres }
        });
      }

      if (query.status) {
        searchBody.query.bool.filter.push({
          term: { 'status.keyword': query.status }
        });
      }

      const response = await this.elasticsearchClient.search({
        index: 'anime',
        body: searchBody
      });

      const data = response.hits.hits.map(hit => hit._source as Anime);
      const total = (response.hits.total as any).value;

      return { data, total };
    } catch (error) {
      Logger.error('Anime search error', error);
      throw new BadRequestException('Search failed');
    }
  }

  async getPopular(limit: number = 20): Promise<Anime[]> {
    const cacheKey = CacheUtil.generateKey('anime', 'popular');
    const cached = await this.getFromCache<Anime[]>(cacheKey);
    if (cached) return cached;

    try {
      const result = await this.pool.query(
        `SELECT * FROM anime WHERE deleted_at IS NULL 
         ORDER BY rating DESC, rating_count DESC LIMIT $1`,
        [limit]
      );

      const animes = result.rows.map(row => this.mapAnime(row));
      await this.setCache(cacheKey, animes, CacheUtil.getTtl('long'));
      return animes;
    } catch (error) {
      Logger.error('Error getting popular anime', error);
      return [];
    }
  }

  async getTrending(limit: number = 20): Promise<Anime[]> {
    const cacheKey = CacheUtil.generateKey('anime', 'trending');
    const cached = await this.getFromCache<Anime[]>(cacheKey);
    if (cached) return cached;

    try {
      const week_ago = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const result = await this.pool.query(
        `SELECT a.*, COUNT(wh.id) as recent_views
         FROM anime a
         LEFT JOIN watch_history wh ON a.id = wh.anime_id AND wh.last_watched > $1
         WHERE a.deleted_at IS NULL
         GROUP BY a.id
         ORDER BY recent_views DESC LIMIT $2`,
        [week_ago, limit]
      );

      const animes = result.rows.map(row => this.mapAnime(row));
      await this.setCache(cacheKey, animes, CacheUtil.getTtl('short'));
      return animes;
    } catch (error) {
      Logger.error('Error getting trending anime', error);
      return [];
    }
  }

  async update(id: string, updates: Partial<Anime>): Promise<Anime> {
    const anime = await this.findById(id);
    if (!anime) {
      throw new NotFoundException('Anime not found');
    }

    const allowedFields = ['title', 'english_title', 'description', 'status', 'genres', 'tags', 'author', 'studio'];
    const updateFields: string[] = [];
    const updateValues: any[] = [];
    let paramCount = 1;

    for (const field of allowedFields) {
      if (field in updates && updates[field as keyof Anime] !== undefined) {
        let value = updates[field as keyof Anime];
        if (['genres', 'tags'].includes(field)) {
          value = JSON.stringify(value);
        }
        updateFields.push(`${field} = $${paramCount}`);
        updateValues.push(value);
        paramCount++;
      }
    }

    if (updateFields.length === 0) {
      return anime;
    }

    updateFields.push(`updated_at = $${paramCount}`);
    updateValues.push(new Date());
    updateValues.push(id);

    try {
      const result = await this.pool.query(
        `UPDATE anime SET ${updateFields.join(', ')} WHERE id = $${paramCount + 1} RETURNING *`,
        updateValues
      );

      const updatedAnime = this.mapAnime(result.rows[0]);
      await this.invalidateAnimeCache(id);
      await this.cacheAnime(updatedAnime);
      await this.indexAnime(updatedAnime);

      Logger.info(`Anime updated: ${id}`);
      return updatedAnime;
    } catch (error) {
      Logger.error(`Error updating anime ${id}`, error);
      throw new BadRequestException('Failed to update anime');
    }
  }

  async addRating(animeId: string, rating: number): Promise<void> {
    if (rating < 1 || rating > 10) {
      throw new BadRequestException('Rating must be between 1 and 10');
    }

    try {
      await this.pool.query(
        `UPDATE anime SET 
         rating = (rating * rating_count + $1) / (rating_count + 1),
         rating_count = rating_count + 1
         WHERE id = $2`,
        [rating, animeId]
      );

      await this.invalidateAnimeCache(animeId);
      Logger.info(`Rating added to anime ${animeId}: ${rating}`);
    } catch (error) {
      Logger.error(`Error adding rating to anime ${animeId}`, error);
      throw new BadRequestException('Failed to add rating');
    }
  }

  async incrementViewCount(animeId: string): Promise<void> {
    try {
      await this.pool.query(
        'UPDATE anime SET view_count = view_count + 1 WHERE id = $1',
        [animeId]
      );

      await this.invalidateAnimeCache(animeId);
    } catch (error) {
      Logger.error(`Error incrementing view count for anime ${animeId}`, error);
    }
  }

  async getSimilar(animeId: string, limit: number = 10): Promise<Anime[]> {
    const anime = await this.findById(animeId);
    if (!anime) return [];

    try {
      const result = await this.pool.query(
        `SELECT a.*, 
         (SELECT COUNT(*) FROM UNNEST(a.genres) g WHERE g = ANY($1)) as genre_matches
         FROM anime a
         WHERE a.id != $2 AND a.deleted_at IS NULL
         ORDER BY genre_matches DESC, rating DESC
         LIMIT $3`,
        [anime.genres, animeId, limit]
      );

      return result.rows.map(row => this.mapAnime(row));
    } catch (error) {
      Logger.error(`Error getting similar anime for ${animeId}`, error);
      return [];
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await this.pool.query(
        'UPDATE anime SET deleted_at = $1 WHERE id = $2',
        [new Date(), id]
      );

      await this.invalidateAnimeCache(id);
      await this.elasticsearchClient.delete({
        index: 'anime',
        id
      });

      Logger.info(`Anime deleted: ${id}`);
      return true;
    } catch (error) {
      Logger.error(`Error deleting anime ${id}`, error);
      return false;
    }
  }

  private async createAnimeFolder(slug: string): Promise<void> {
    try {
      const animeDir = path.join(this.animeStoragePath, slug);
      const episodesDir = path.join(animeDir, 'episodes');

      await fs.mkdir(animeDir, { recursive: true });
      await fs.mkdir(episodesDir, { recursive: true });

      Logger.info(`Anime folder created: ${slug}`);
    } catch (error) {
      Logger.error(`Error creating anime folder ${slug}`, error);
      throw new BadRequestException('Failed to create anime folder');
    }
  }

  private mapAnime(row: any): Anime {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      english_title: row.english_title,
      description: row.description,
      cover_image: row.cover_image,
      banner_image: row.banner_image,
      poster_image: row.poster_image,
      status: row.status,
      total_episodes: row.total_episodes,
      released_year: row.released_year,
      genres: row.genres || [],
      tags: row.tags || [],
      rating: parseFloat(row.rating),
      rating_count: row.rating_count,
      author: row.author,
      studio: row.studio,
      is_premium_locked: row.is_premium_locked,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }

  private async indexAnime(anime: Anime): Promise<void> {
    try {
      await this.elasticsearchClient.index({
        index: 'anime',
        id: anime.id,
        body: {
          ...anime,
          indexed_at: new Date()
        }
      });
    } catch (error) {
      Logger.error(`Error indexing anime ${anime.id}`, error);
    }
  }

  private async cacheAnime(anime: Anime): Promise<void> {
    const ttl = 24 * 60 * 60;
    await this.setCache(`anime:${anime.id}`, anime, ttl);
    await this.setCache(`anime:slug:${anime.slug}`, anime, ttl);
  }

  private async invalidateAnimeCache(id: string): Promise<void> {
    const anime = await this.findById(id);
    if (anime) {
      await this.deleteCache(`anime:${id}`);
      await this.deleteCache(`anime:slug:${anime.slug}`);
    }
    await this.deleteCache(CacheUtil.generateKey('anime', 'popular'));
    await this.deleteCache(CacheUtil.generateKey('anime', 'trending'));
  }

  private getSortClause(sortBy?: string): any[] {
    switch (sortBy) {
      case 'latest':
        return [{ created_at: { order: 'desc' } }];
      case 'trending':
        return [{ view_count: { order: 'desc' } }];
      case 'most_watched':
        return [{ watch_count: { order: 'desc' } }];
      case 'rating':
      default:
        return [{ rating: { order: 'desc' } }];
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
