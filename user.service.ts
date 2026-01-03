import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { User, CreateUserRequest, UserProfile, UserSession, PremiumTier } from './types';
import { HashUtil, DbUtil, ValidatorUtil, Logger } from '../backend/shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class UserService {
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

  async create(createUserRequest: CreateUserRequest): Promise<User> {
    const { username, email, password } = createUserRequest;

    const existingUser = await this.findByEmail(email);
    if (existingUser) {
      throw new BadRequestException('User with this email already exists');
    }

    const userId = DbUtil.generateId('user_');
    const now = new Date();

    try {
      const result = await this.pool.query(
        `INSERT INTO users (id, username, email, password_hash, premium_tier, email_notifications_enabled, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [userId, username, email, password, PremiumTier.NONE, true, now, now]
      );

      Logger.info(`User created: ${email}`);
      return this.mapUser(result.rows[0]);
    } catch (error: any) {
      Logger.error('User creation error', error);
      throw new BadRequestException('Failed to create user');
    }
  }

  async findById(id: string): Promise<User | null> {
    const cached = await this.getFromCache<User>(`user:${id}`);
    if (cached) return cached;

    try {
      const result = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
      const user = result.rows[0] ? this.mapUser(result.rows[0]) : null;

      if (user) {
        await this.cacheUser(user);
      }

      return user;
    } catch (error) {
      Logger.error(`Error finding user ${id}`, error);
      return null;
    }
  }

  async findByEmail(email: string): Promise<User | null> {
    const cached = await this.getFromCache<User>(`user:email:${email}`);
    if (cached) return cached;

    try {
      const result = await this.pool.query('SELECT * FROM users WHERE email = $1', [email]);
      const user = result.rows[0] ? this.mapUser(result.rows[0]) : null;

      if (user) {
        await this.cacheUser(user);
      }

      return user;
    } catch (error) {
      Logger.error(`Error finding user by email ${email}`, error);
      return null;
    }
  }

  async findByUsername(username: string): Promise<User | null> {
    try {
      const result = await this.pool.query('SELECT * FROM users WHERE username = $1', [username]);
      return result.rows[0] ? this.mapUser(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error finding user by username ${username}`, error);
      return null;
    }
  }

  async verifyPassword(email: string, password: string): Promise<User | null> {
    const user = await this.findByEmail(email);
    if (!user) return null;

    const isValid = HashUtil.verifyPassword(password, user.password_hash);
    return isValid ? user : null;
  }

  async updateProfile(userId: string, updates: Partial<User>): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const allowedFields = ['avatar_url', 'bio', 'email_notifications_enabled'];
    const updateFields: string[] = [];
    const updateValues: any[] = [];
    let paramCount = 1;

    for (const field of allowedFields) {
      if (field in updates && updates[field as keyof User] !== undefined) {
        updateFields.push(`${field} = $${paramCount}`);
        updateValues.push(updates[field as keyof User]);
        paramCount++;
      }
    }

    if (updateFields.length === 0) {
      return user;
    }

    updateFields.push(`updated_at = $${paramCount}`);
    updateValues.push(new Date());
    updateValues.push(userId);

    try {
      const result = await this.pool.query(
        `UPDATE users SET ${updateFields.join(', ')} WHERE id = $${paramCount + 1} RETURNING *`,
        updateValues
      );

      const updatedUser = this.mapUser(result.rows[0]);
      await this.invalidateUserCache(userId);
      await this.cacheUser(updatedUser);

      Logger.info(`User profile updated: ${userId}`);
      return updatedUser;
    } catch (error) {
      Logger.error(`Error updating user profile ${userId}`, error);
      throw new BadRequestException('Failed to update profile');
    }
  }

  async addPremium(userId: string, tier: PremiumTier, durationDays: number): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const premiumUntil = new Date();
    premiumUntil.setDate(premiumUntil.getDate() + durationDays);

    try {
      const result = await this.pool.query(
        `UPDATE users SET premium_tier = $1, premium_until = $2, updated_at = $3 WHERE id = $4 RETURNING *`,
        [tier, premiumUntil, new Date(), userId]
      );

      const updatedUser = this.mapUser(result.rows[0]);
      await this.invalidateUserCache(userId);
      await this.cacheUser(updatedUser);

      Logger.info(`Premium added to user ${userId}: ${tier} for ${durationDays} days`);
      return updatedUser;
    } catch (error) {
      Logger.error(`Error adding premium to user ${userId}`, error);
      throw new BadRequestException('Failed to add premium');
    }
  }

  async removePremium(userId: string): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    try {
      const result = await this.pool.query(
        `UPDATE users SET premium_tier = $1, premium_until = NULL, updated_at = $2 WHERE id = $3 RETURNING *`,
        [PremiumTier.NONE, new Date(), userId]
      );

      const updatedUser = this.mapUser(result.rows[0]);
      await this.invalidateUserCache(userId);
      await this.cacheUser(updatedUser);

      Logger.info(`Premium removed from user ${userId}`);
      return updatedUser;
    } catch (error) {
      Logger.error(`Error removing premium from user ${userId}`, error);
      throw new BadRequestException('Failed to remove premium');
    }
  }

  async saveSession(session: UserSession): Promise<boolean> {
    try {
      const key = `session:${session.user_id}:${session.device_id}`;
      await this.setCache(key, session, 30 * 24 * 60 * 60);
      Logger.info(`Session saved for user ${session.user_id}`);
      return true;
    } catch (error) {
      Logger.error('Error saving session', error);
      return false;
    }
  }

  async getSession(userId: string, deviceId: string): Promise<UserSession | null> {
    const key = `session:${userId}:${deviceId}`;
    return this.getFromCache<UserSession>(key);
  }

  async getAllSessions(userId: string): Promise<UserSession[]> {
    try {
      const pattern = `session:${userId}:*`;
      const keys = await this.redisClient.keys(pattern);
      
      const sessions: UserSession[] = [];
      for (const key of keys) {
        const session = await this.getFromCache<UserSession>(key);
        if (session) sessions.push(session);
      }

      return sessions;
    } catch (error) {
      Logger.error(`Error getting sessions for user ${userId}`, error);
      return [];
    }
  }

  async removeSession(userId: string, deviceId: string): Promise<boolean> {
    try {
      const key = `session:${userId}:${deviceId}`;
      await this.deleteCache(key);
      Logger.info(`Session removed for user ${userId}`);
      return true;
    } catch (error) {
      Logger.error('Error removing session', error);
      return false;
    }
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const user = await this.findById(userId);
    if (!user) return null;

    try {
      const followersResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM follows WHERE followed_id = $1',
        [userId]
      );
      const followingResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM follows WHERE follower_id = $1',
        [userId]
      );

      return {
        id: user.id,
        username: user.username,
        avatar_url: user.avatar_url,
        bio: user.bio,
        premium_tier: user.premium_tier,
        premium_until: user.premium_until,
        followers_count: parseInt(followersResult.rows[0].count, 10),
        following_count: parseInt(followingResult.rows[0].count, 10),
        created_at: user.created_at
      };
    } catch (error) {
      Logger.error(`Error getting profile for user ${userId}`, error);
      return null;
    }
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<boolean> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isValidOld = HashUtil.verifyPassword(oldPassword, user.password_hash);
    if (!isValidOld) {
      throw new BadRequestException('Current password is incorrect');
    }

    try {
      await this.pool.query(
        'UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3',
        [HashUtil.hashPassword(newPassword), new Date(), userId]
      );

      await this.invalidateUserCache(userId);
      Logger.info(`Password changed for user ${userId}`);
      return true;
    } catch (error) {
      Logger.error(`Error changing password for user ${userId}`, error);
      throw new BadRequestException('Failed to change password');
    }
  }

  async delete(userId: string): Promise<boolean> {
    try {
      await this.pool.query(
        'UPDATE users SET deleted_at = $1 WHERE id = $2',
        [new Date(), userId]
      );

      await this.invalidateUserCache(userId);
      Logger.info(`User deleted: ${userId}`);
      return true;
    } catch (error) {
      Logger.error(`Error deleting user ${userId}`, error);
      return false;
    }
  }

  private mapUser(row: any): User {
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      password_hash: row.password_hash,
      avatar_url: row.avatar_url,
      bio: row.bio,
      premium_tier: row.premium_tier,
      premium_until: row.premium_until,
      anime_premium_anime_ids: row.anime_premium_anime_ids || [],
      episode_premium_episode_ids: row.episode_premium_episode_ids || [],
      email_notifications_enabled: row.email_notifications_enabled,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at
    };
  }

  private async cacheUser(user: User): Promise<void> {
    const ttl = 24 * 60 * 60;
    await this.setCache(`user:${user.id}`, user, ttl);
    await this.setCache(`user:email:${user.email}`, user, ttl);
  }

  private async invalidateUserCache(userId: string): Promise<void> {
    const user = await this.findById(userId);
    if (user) {
      await this.deleteCache(`user:${userId}`);
      await this.deleteCache(`user:email:${user.email}`);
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
