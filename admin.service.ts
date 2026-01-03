import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminLog, ContentModerationRule, AnalyticsDashboard, UserRole } from '../../shared/types';
import { DbUtil, Logger, DateUtil, CacheUtil } from '../../shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AdminService {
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

  async verifyAdminRole(userId: string): Promise<boolean> {
    try {
      const result = await this.pool.query(
        'SELECT role FROM users WHERE id = $1',
        [userId]
      );

      const user = result.rows[0];
      return user && (user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR);
    } catch (error) {
      Logger.error(`Error verifying admin role for ${userId}`, error);
      return false;
    }
  }

  async logAction(
    adminId: string,
    action: string,
    targetType: string,
    targetId: string,
    changes: Record<string, any>
  ): Promise<AdminLog> {
    const logId = DbUtil.generateId('log_');

    try {
      const result = await this.pool.query(
        `INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, changes, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [logId, adminId, action, targetType, targetId, JSON.stringify(changes), new Date()]
      );

      Logger.info(`Admin action logged: ${action} on ${targetType}:${targetId}`);
      return this.mapAdminLog(result.rows[0]);
    } catch (error) {
      Logger.error('Admin log creation error', error);
      throw new BadRequestException('Failed to log action');
    }
  }

  async getAnalyticsDashboard(): Promise<AnalyticsDashboard> {
    const cacheKey = CacheUtil.generateKey('analytics', 'dashboard');
    const cached = await this.getFromCache<AnalyticsDashboard>(cacheKey);
    if (cached) return cached;

    try {
      const totalUsersResult = await this.pool.query('SELECT COUNT(*) as count FROM users WHERE deleted_at IS NULL');
      const premiumUsersResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM users WHERE premium_tier != $1 AND deleted_at IS NULL',
        ['none']
      );

      const watchTimeResult = await this.pool.query(
        'SELECT SUM(COALESCE(e.duration, 0)) as total FROM watch_history wh JOIN episodes e ON wh.episode_id = e.id'
      );

      const revenueResult = await this.pool.query(
        'SELECT SUM(amount) as total FROM payments WHERE status = $1',
        ['completed']
      );

      const topAnimeResult = await this.pool.query(
        `SELECT a.id, COUNT(wh.id) as view_count
         FROM anime a
         LEFT JOIN watch_history wh ON a.id = wh.anime_id
         GROUP BY a.id
         ORDER BY view_count DESC
         LIMIT 10`
      );

      const topEpisodesResult = await this.pool.query(
        `SELECT e.id, COUNT(wh.id) as view_count
         FROM episodes e
         LEFT JOIN watch_history wh ON e.id = wh.episode_id
         GROUP BY e.id
         ORDER BY view_count DESC
         LIMIT 10`
      );

      const realTimeViewersResult = await this.pool.query(
        `SELECT COUNT(DISTINCT user_id) as count FROM sessions 
         WHERE last_activity > NOW() - INTERVAL '5 minutes'`
      );

      const avgWatchTimeResult = await this.pool.query(
        'SELECT AVG(COALESCE(e.duration, 0)) as avg FROM watch_history wh JOIN episodes e ON wh.episode_id = e.id'
      );

      const conversionResult = await this.pool.query(
        `SELECT 
         CAST(COUNT(CASE WHEN premium_tier != 'none' THEN 1 END) AS FLOAT) / COUNT(*) * 100 as rate
         FROM users WHERE deleted_at IS NULL`
      );

      const dashboard: AnalyticsDashboard = {
        total_users: parseInt(totalUsersResult.rows[0].count, 10),
        premium_users: parseInt(premiumUsersResult.rows[0].count, 10),
        total_watch_time: parseInt(watchTimeResult.rows[0].total || 0, 10),
        total_revenue: parseInt(revenueResult.rows[0].total || 0, 10),
        top_anime: topAnimeResult.rows.map(r => ({ anime_id: r.id, watch_count: r.view_count })),
        top_episodes: topEpisodesResult.rows.map(r => ({ episode_id: r.id, view_count: r.view_count })),
        real_time_viewers: parseInt(realTimeViewersResult.rows[0].count || 0, 10),
        average_watch_time: parseInt(avgWatchTimeResult.rows[0].avg || 0, 10),
        conversion_rate: parseFloat(conversionResult.rows[0].rate || 0),
        cdn_usage_gb: 0
      };

      await this.setCache(cacheKey, dashboard, CacheUtil.getTtl('short'));
      return dashboard;
    } catch (error) {
      Logger.error('Error getting analytics dashboard', error);
      throw new BadRequestException('Failed to get analytics');
    }
  }

  async getModerationRules(): Promise<ContentModerationRule[]> {
    try {
      const result = await this.pool.query('SELECT * FROM moderation_rules WHERE is_enabled = true');
      return result.rows.map(row => this.mapModerationRule(row));
    } catch (error) {
      Logger.error('Error getting moderation rules', error);
      return [];
    }
  }

  async createModerationRule(
    ruleType: 'auto_ban' | 'shadow_ban' | 'warning',
    keywords: string[]
  ): Promise<ContentModerationRule> {
    const ruleId = DbUtil.generateId('rule_');

    try {
      const result = await this.pool.query(
        `INSERT INTO moderation_rules (id, rule_type, keywords, is_enabled, created_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [ruleId, ruleType, JSON.stringify(keywords), true, new Date()]
      );

      Logger.info(`Moderation rule created: ${ruleId}`);
      return this.mapModerationRule(result.rows[0]);
    } catch (error) {
      Logger.error('Moderation rule creation error', error);
      throw new BadRequestException('Failed to create moderation rule');
    }
  }

  async banUser(adminId: string, userId: string, reason: string): Promise<boolean> {
    try {
      await this.logAction(adminId, 'ban_user', 'user', userId, { reason });

      await this.pool.query(
        `UPDATE users SET deleted_at = $1, ban_reason = $2 WHERE id = $3`,
        [new Date(), reason, userId]
      );

      Logger.info(`User banned: ${userId}, reason: ${reason}`);
      return true;
    } catch (error) {
      Logger.error(`Error banning user ${userId}`, error);
      throw new BadRequestException('Failed to ban user');
    }
  }

  async shadowBanUser(adminId: string, userId: string, reason: string): Promise<boolean> {
    try {
      await this.logAction(adminId, 'shadow_ban_user', 'user', userId, { reason });

      await this.pool.query(
        `UPDATE users SET is_shadow_banned = true, ban_reason = $1 WHERE id = $2`,
        [reason, userId]
      );

      Logger.info(`User shadow banned: ${userId}, reason: ${reason}`);
      return true;
    } catch (error) {
      Logger.error(`Error shadow banning user ${userId}`, error);
      throw new BadRequestException('Failed to shadow ban user');
    }
  }

  async removeComment(adminId: string, commentId: string, reason: string): Promise<boolean> {
    try {
      await this.logAction(adminId, 'remove_comment', 'comment', commentId, { reason });

      await this.pool.query(
        `UPDATE comments SET status = $1, moderation_reason = $2, moderation_date = $3 WHERE id = $4`,
        ['removed', reason, new Date(), commentId]
      );

      Logger.info(`Comment removed: ${commentId}, reason: ${reason}`);
      return true;
    } catch (error) {
      Logger.error(`Error removing comment ${commentId}`, error);
      throw new BadRequestException('Failed to remove comment');
    }
  }

  async bulkPublishEpisodes(adminId: string, animeId: string): Promise<number> {
    try {
      const result = await this.pool.query(
        `UPDATE episodes SET status = $1, updated_at = $2 WHERE anime_id = $3 AND status = $4
         RETURNING id`,
        ['published', new Date(), animeId, 'draft']
      );

      await this.logAction(adminId, 'bulk_publish_episodes', 'anime', animeId, {
        episodes_published: result.rowCount
      });

      Logger.info(`Bulk published ${result.rowCount} episodes for anime ${animeId}`);
      return result.rowCount || 0;
    } catch (error) {
      Logger.error(`Error bulk publishing episodes for anime ${animeId}`, error);
      throw new BadRequestException('Failed to bulk publish episodes');
    }
  }

  async getAdminLogs(limit: number = 100, offset: number = 0): Promise<AdminLog[]> {
    try {
      const result = await this.pool.query(
        `SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
        [limit, offset]
      );

      return result.rows.map(row => this.mapAdminLog(row));
    } catch (error) {
      Logger.error('Error getting admin logs', error);
      return [];
    }
  }

  async getSystemHealth(): Promise<Record<string, any>> {
    try {
      const dbConnectionResult = await this.pool.query('SELECT NOW()');
      const dbHealth = dbConnectionResult.rows.length > 0 ? 'healthy' : 'unhealthy';

      const redisHealth = await this.redisClient.ping();

      return {
        database: dbHealth,
        redis: redisHealth === 'PONG' ? 'healthy' : 'unhealthy',
        timestamp: new Date()
      };
    } catch (error) {
      Logger.error('Error checking system health', error);
      return {
        database: 'unhealthy',
        redis: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date()
      };
    }
  }

  async clearCache(pattern: string = '*'): Promise<number> {
    try {
      const keys = await this.redisClient.keys(pattern);
      if (keys.length === 0) return 0;

      await this.redisClient.del(...keys);
      Logger.info(`Cleared ${keys.length} cache keys with pattern ${pattern}`);
      return keys.length;
    } catch (error) {
      Logger.error('Error clearing cache', error);
      return 0;
    }
  }

  async reindexSearch(): Promise<boolean> {
    try {
      Logger.info('Starting search reindex...');

      const animes = await this.pool.query('SELECT * FROM anime WHERE deleted_at IS NULL');

      for (const anime of animes.rows) {
        await this.redisClient.set(
          `anime:search:${anime.id}`,
          JSON.stringify(anime),
          'EX',
          86400
        );
      }

      Logger.info(`Reindexed ${animes.rows.length} anime`);
      return true;
    } catch (error) {
      Logger.error('Search reindex error', error);
      return false;
    }
  }

  async getStorageStats(): Promise<Record<string, any>> {
    try {
      const episodeCountResult = await this.pool.query('SELECT COUNT(*) as count FROM episodes WHERE deleted_at IS NULL');
      const totalViewsResult = await this.pool.query('SELECT COUNT(*) as count FROM watch_history');
      const usersResult = await this.pool.query('SELECT COUNT(*) as count FROM users WHERE deleted_at IS NULL');

      return {
        total_episodes: parseInt(episodeCountResult.rows[0].count, 10),
        total_views: parseInt(totalViewsResult.rows[0].count, 10),
        total_users: parseInt(usersResult.rows[0].count, 10),
        timestamp: new Date()
      };
    } catch (error) {
      Logger.error('Error getting storage stats', error);
      return {};
    }
  }

  private mapAdminLog(row: any): AdminLog {
    return {
      id: row.id,
      admin_id: row.admin_id,
      action: row.action,
      target_type: row.target_type,
      target_id: row.target_id,
      changes: JSON.parse(row.changes),
      created_at: row.created_at
    };
  }

  private mapModerationRule(row: any): ContentModerationRule {
    return {
      id: row.id,
      rule_type: row.rule_type,
      keywords: JSON.parse(row.keywords),
      is_enabled: row.is_enabled
    };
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
}
