import { ApiResponse, PaginatedResponse, PaginationMeta, ApiError } from './types';
import * as crypto from 'crypto';

// Response builders
export class ResponseBuilder {
  static success<T>(data: T, statusCode: number = 200): ApiResponse<T> {
    return {
      success: true,
      data,
      timestamp: new Date()
    };
  }

  static paginated<T>(
    data: T[],
    page: number,
    limit: number,
    total: number
  ): PaginatedResponse<T> {
    return {
      success: true,
      data,
      meta: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit)
      },
      timestamp: new Date()
    };
  }

  static error(
    code: string,
    message: string,
    statusCode: number = 400,
    details?: any
  ): ApiResponse<any> {
    return {
      success: false,
      error: {
        code,
        message,
        details
      },
      timestamp: new Date()
    };
  }
}

// Hash utilities
export class HashUtil {
  static hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512');
    return `${salt}:${hash.toString('hex')}`;
  }

  static verifyPassword(password: string, hash: string): boolean {
    const [salt, passwordHash] = hash.split(':');
    const newHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512');
    return newHash.toString('hex') === passwordHash;
  }

  static hashData(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  static generateRandomToken(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }
}

// JWT utilities
export class JwtUtil {
  static sign(payload: any, secret: string, expiresIn: string = '24h'): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64');
    const body = Buffer.from(JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000)
    })).toString('base64');

    const signature = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64');

    return `${header}.${body}.${signature}`;
  }

  static verify(token: string, secret: string): any {
    const [header, body, signature] = token.split('.');
    const newSignature = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64');

    if (signature !== newSignature) {
      throw new ApiError('INVALID_TOKEN', 'Token signature is invalid', 401);
    }

    const decoded = JSON.parse(Buffer.from(body, 'base64').toString());
    return decoded;
  }
}

// Database utilities
export class DbUtil {
  static escapeSql(str: string): string {
    return str.replace(/'/g, "''");
  }

  static buildWhereClause(filters: Record<string, any>): string {
    const conditions = [];
    for (const [key, value] of Object.entries(filters)) {
      if (value === null || value === undefined) continue;

      if (Array.isArray(value)) {
        const placeholders = value.map((_, i) => `$${i + 1}`).join(',');
        conditions.push(`${key} IN (${placeholders})`);
      } else {
        conditions.push(`${key} = $${conditions.length + 1}`);
      }
    }
    return conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  }

  static generateId(prefix: string = ''): string {
    return `${prefix}${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }
}

// Cache utilities
export class CacheUtil {
  static generateKey(...parts: string[]): string {
    return parts.filter(p => p).join(':');
  }

  static getTtl(duration: 'short' | 'medium' | 'long' = 'medium'): number {
    const ttls = {
      short: 300,       // 5 minutes
      medium: 3600,     // 1 hour
      long: 86400       // 24 hours
    };
    return ttls[duration];
  }
}

// Validation utilities
export class ValidatorUtil {
  static isValidEmail(email: string): boolean {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  }

  static isValidUsername(username: string): boolean {
    return /^[a-zA-Z0-9_-]{3,20}$/.test(username);
  }

  static isValidPassword(password: string): boolean {
    return password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);
  }

  static isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  static isValidVideoFormat(filename: string): boolean {
    const validFormats = ['.mp4', '.mkv', '.avi', '.mov', '.webm'];
    return validFormats.some(fmt => filename.toLowerCase().endsWith(fmt));
  }

  static isValidImageFormat(filename: string): boolean {
    const validFormats = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];
    return validFormats.some(fmt => filename.toLowerCase().endsWith(fmt));
  }

  static isValidSubtitleFormat(filename: string): boolean {
    const validFormats = ['.vtt', '.srt', '.ass', '.ssa'];
    return validFormats.some(fmt => filename.toLowerCase().endsWith(fmt));
  }
}

// File utilities
export class FileUtil {
  static getFileExtension(filename: string): string {
    return filename.split('.').pop() || '';
  }

  static getFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  static sanitizeFilename(filename: string): string {
    return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  static generateSlug(title: string): string {
    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}

// Date utilities
export class DateUtil {
  static addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  static addHours(date: Date, hours: number): Date {
    return new Date(date.getTime() + hours * 3600000);
  }

  static isExpired(expiryDate: Date): boolean {
    return new Date() > expiryDate;
  }

  static getDaysDifference(date1: Date, date2: Date): number {
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.floor((date2.getTime() - date1.getTime()) / msPerDay);
  }

  static getUnixTimestamp(date?: Date): number {
    return Math.floor((date || new Date()).getTime() / 1000);
  }

  static formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    }
    return `${secs}s`;
  }
}

// Number utilities
export class NumberUtil {
  static roundToTwo(num: number): number {
    return Math.round(num * 100) / 100;
  }

  static generateSequence(start: number, end: number): number[] {
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }

  static calculatePercentage(current: number, total: number): number {
    return this.roundToTwo((current / total) * 100);
  }

  static generateRandomNumber(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
}

// String utilities
export class StringUtil {
  static capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  static truncate(str: string, length: number, suffix: string = '...'): string {
    if (str.length <= length) return str;
    return str.slice(0, length) + suffix;
  }

  static escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
  }

  static stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, '');
  }

  static generateUniqueString(prefix: string = ''): string {
    return `${prefix}${Date.now()}${crypto.randomBytes(4).toString('hex')}`;
  }
}

// Logger
export class Logger {
  static info(message: string, data?: any): void {
    console.log(`[INFO] ${new Date().toISOString()} - ${message}`, data || '');
  }

  static error(message: string, error?: any): void {
    console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, error || '');
  }

  static warn(message: string, data?: any): void {
    console.warn(`[WARN] ${new Date().toISOString()} - ${message}`, data || '');
  }

  static debug(message: string, data?: any): void {
    if (process.env.DEBUG === 'true') {
      console.debug(`[DEBUG] ${new Date().toISOString()} - ${message}`, data || '');
    }
  }
}

// Rate limiter
export class RateLimiter {
  private attempts: Map<string, { count: number; resetTime: number }> = new Map();

  check(key: string, maxAttempts: number = 10, windowMs: number = 60000): boolean {
    const now = Date.now();
    const record = this.attempts.get(key);

    if (!record || now > record.resetTime) {
      this.attempts.set(key, { count: 1, resetTime: now + windowMs });
      return true;
    }

    if (record.count >= maxAttempts) {
      return false;
    }

    record.count++;
    return true;
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}

// Retry utility
export async function retry<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: any;

  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (i < maxAttempts - 1) {
        await new Promise(resolve => setTimeout(resolve, delayMs * (i + 1)));
      }
    }
  }

  throw lastError;
}

// Batch processor
export async function batchProcess<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  batchSize: number = 10
): Promise<R[]> {
  const results: R[] = [];

  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(processor));
    results.push(...batchResults);
  }

  return results;
}
