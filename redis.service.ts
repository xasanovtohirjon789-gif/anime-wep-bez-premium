import { Injectable } from '@nestjs/common';
import * as redis from 'redis';
import { Logger } from '../../shared/utils';

@Injectable()
export class RedisService {
  private client: redis.RedisClient;
  private connected: boolean = false;

  constructor() {
    this.client = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });

    this.client.on('error', (err) => {
      Logger.error('Redis connection error', err);
    });

    this.client.on('connect', () => {
      this.connected = true;
      Logger.info('Redis connected');
    });

    this.connect();
  }

  private async connect() {
    try {
      await this.client.connect();
    } catch (error) {
      Logger.error('Failed to connect to Redis', error);
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      if (!this.connected) return null;
      const value = await this.client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      Logger.error(`Redis GET error for key ${key}`, error);
      return null;
    }
  }

  async set(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
    try {
      if (!this.connected) return false;
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      
      if (ttlSeconds) {
        await this.client.setEx(key, ttlSeconds, stringValue);
      } else {
        await this.client.set(key, stringValue);
      }
      return true;
    } catch (error) {
      Logger.error(`Redis SET error for key ${key}`, error);
      return false;
    }
  }

  async del(...keys: string[]): Promise<number> {
    try {
      if (!this.connected) return 0;
      return await this.client.del(keys);
    } catch (error) {
      Logger.error('Redis DEL error', error);
      return 0;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      if (!this.connected) return false;
      return (await this.client.exists(key)) === 1;
    } catch (error) {
      Logger.error(`Redis EXISTS error for key ${key}`, error);
      return false;
    }
  }

  async incr(key: string, increment: number = 1): Promise<number> {
    try {
      if (!this.connected) return 0;
      return await this.client.incrBy(key, increment);
    } catch (error) {
      Logger.error(`Redis INCR error for key ${key}`, error);
      return 0;
    }
  }

  async expire(key: string, ttlSeconds: number): Promise<boolean> {
    try {
      if (!this.connected) return false;
      return (await this.client.expire(key, ttlSeconds)) === 1;
    } catch (error) {
      Logger.error(`Redis EXPIRE error for key ${key}`, error);
      return false;
    }
  }

  async ttl(key: string): Promise<number> {
    try {
      if (!this.connected) return -2;
      return await this.client.ttl(key);
    } catch (error) {
      Logger.error(`Redis TTL error for key ${key}`, error);
      return -2;
    }
  }

  async lpush(key: string, ...values: any[]): Promise<number> {
    try {
      if (!this.connected) return 0;
      return await this.client.lPush(key, values.map(v => 
        typeof v === 'string' ? v : JSON.stringify(v)
      ));
    } catch (error) {
      Logger.error(`Redis LPUSH error for key ${key}`, error);
      return 0;
    }
  }

  async lpop<T>(key: string, count?: number): Promise<T | T[] | null> {
    try {
      if (!this.connected) return null;
      if (count) {
        const values = await this.client.lPop(key, count) as string[];
        return values?.map(v => JSON.parse(v)) || [];
      } else {
        const value = await this.client.lPop(key) as string;
        return value ? JSON.parse(value) : null;
      }
    } catch (error) {
      Logger.error(`Redis LPOP error for key ${key}`, error);
      return null;
    }
  }

  async lrange<T>(key: string, start: number, stop: number): Promise<T[]> {
    try {
      if (!this.connected) return [];
      const values = await this.client.lRange(key, start, stop) as string[];
      return values?.map(v => JSON.parse(v)) || [];
    } catch (error) {
      Logger.error(`Redis LRANGE error for key ${key}`, error);
      return [];
    }
  }

  async hset(key: string, field: string, value: any): Promise<number> {
    try {
      if (!this.connected) return 0;
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      return await this.client.hSet(key, field, stringValue);
    } catch (error) {
      Logger.error(`Redis HSET error for key ${key}`, error);
      return 0;
    }
  }

  async hget<T>(key: string, field: string): Promise<T | null> {
    try {
      if (!this.connected) return null;
      const value = await this.client.hGet(key, field);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      Logger.error(`Redis HGET error for key ${key}`, error);
      return null;
    }
  }

  async hgetall<T>(key: string): Promise<Record<string, T>> {
    try {
      if (!this.connected) return {};
      const values = await this.client.hGetAll(key);
      const result: Record<string, T> = {};
      for (const [field, value] of Object.entries(values)) {
        result[field] = JSON.parse(value);
      }
      return result;
    } catch (error) {
      Logger.error(`Redis HGETALL error for key ${key}`, error);
      return {};
    }
  }

  async hdel(key: string, ...fields: string[]): Promise<number> {
    try {
      if (!this.connected) return 0;
      return await this.client.hDel(key, fields);
    } catch (error) {
      Logger.error(`Redis HDEL error for key ${key}`, error);
      return 0;
    }
  }

  async sadd(key: string, ...members: any[]): Promise<number> {
    try {
      if (!this.connected) return 0;
      const stringMembers = members.map(m => 
        typeof m === 'string' ? m : JSON.stringify(m)
      );
      return await this.client.sAdd(key, stringMembers);
    } catch (error) {
      Logger.error(`Redis SADD error for key ${key}`, error);
      return 0;
    }
  }

  async smembers<T>(key: string): Promise<T[]> {
    try {
      if (!this.connected) return [];
      const members = await this.client.sMembers(key);
      return members?.map(m => JSON.parse(m)) || [];
    } catch (error) {
      Logger.error(`Redis SMEMBERS error for key ${key}`, error);
      return [];
    }
  }

  async sismember<T>(key: string, member: T): Promise<boolean> {
    try {
      if (!this.connected) return false;
      const stringMember = typeof member === 'string' ? member : JSON.stringify(member);
      return (await this.client.sIsMember(key, stringMember)) === 1;
    } catch (error) {
      Logger.error(`Redis SISMEMBER error for key ${key}`, error);
      return false;
    }
  }

  async srem(key: string, ...members: any[]): Promise<number> {
    try {
      if (!this.connected) return 0;
      const stringMembers = members.map(m => 
        typeof m === 'string' ? m : JSON.stringify(m)
      );
      return await this.client.sRem(key, stringMembers);
    } catch (error) {
      Logger.error(`Redis SREM error for key ${key}`, error);
      return 0;
    }
  }

  async zadd(key: string, members: { score: number; member: any }[]): Promise<number> {
    try {
      if (!this.connected) return 0;
      const scoredMembers = members.map(m => ({
        score: m.score,
        value: typeof m.member === 'string' ? m.member : JSON.stringify(m.member)
      }));
      return await this.client.zAdd(key, scoredMembers);
    } catch (error) {
      Logger.error(`Redis ZADD error for key ${key}`, error);
      return 0;
    }
  }

  async zrange<T>(key: string, start: number, stop: number, withScores?: boolean): Promise<T[] | Array<{ member: T; score: number }>> {
    try {
      if (!this.connected) return [];
      if (withScores) {
        const results = await this.client.zRange(key, start, stop, { withScores: true });
        return results?.map(r => ({
          member: JSON.parse((r as any).value),
          score: (r as any).score
        })) || [];
      } else {
        const results = await this.client.zRange(key, start, stop);
        return results?.map(r => JSON.parse(r)) || [];
      }
    } catch (error) {
      Logger.error(`Redis ZRANGE error for key ${key}`, error);
      return [];
    }
  }

  async flushdb(): Promise<boolean> {
    try {
      if (!this.connected) return false;
      await this.client.flushDb();
      return true;
    } catch (error) {
      Logger.error('Redis FLUSHDB error', error);
      return false;
    }
  }

  async disconnect(): Promise<void> {
    try {
      if (this.connected) {
        await this.client.quit();
        this.connected = false;
        Logger.info('Redis disconnected');
      }
    } catch (error) {
      Logger.error('Redis disconnect error', error);
    }
  }
}
