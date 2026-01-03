import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { Payment, PaymentProvider, PaymentStatus, PremiumPackage, PremiumVoucher, GiftPremium, PremiumTier } from '../../shared/types';
import { DbUtil, Logger, DateUtil, StringUtil } from '../../shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import * as axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';

@Injectable()
export class PaymentService {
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

  async getPremiumPackages(): Promise<PremiumPackage[]> {
    try {
      const result = await this.pool.query('SELECT * FROM premium_packages ORDER BY price ASC');
      return result.rows.map(row => this.mapPremiumPackage(row));
    } catch (error) {
      Logger.error('Error getting premium packages', error);
      return [];
    }
  }

  async createPayment(
    userId: string,
    packageId: string,
    provider: PaymentProvider,
    amount: number,
    currency: string
  ): Promise<Payment> {
    const paymentId = DbUtil.generateId('pay_');
    const now = new Date();

    try {
      const result = await this.pool.query(
        `INSERT INTO payments (id, user_id, amount, currency, provider, status, premium_package_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [paymentId, userId, amount, currency, provider, PaymentStatus.PENDING, packageId, now]
      );

      const payment = this.mapPayment(result.rows[0]);
      Logger.info(`Payment created: ${paymentId} for user ${userId}`);
      return payment;
    } catch (error) {
      Logger.error('Payment creation error', error);
      throw new BadRequestException('Failed to create payment');
    }
  }

  async processPayment(
    paymentId: string,
    provider: PaymentProvider,
    transactionData: any
  ): Promise<Payment> {
    const payment = await this.findPaymentById(paymentId);
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    try {
      let isValid = false;

      switch (provider) {
        case PaymentProvider.PAYME:
          isValid = await this.validatePaymePayment(transactionData);
          break;
        case PaymentProvider.CLICK:
          isValid = await this.validateClickPayment(transactionData);
          break;
        case PaymentProvider.CRYPTO:
          isValid = await this.validateCryptoPayment(transactionData);
          break;
      }

      if (!isValid) {
        throw new BadRequestException('Invalid payment data');
      }

      const result = await this.pool.query(
        `UPDATE payments SET status = $1, transaction_id = $2, completed_at = $3 WHERE id = $4 RETURNING *`,
        [PaymentStatus.COMPLETED, transactionData.transaction_id, new Date(), paymentId]
      );

      const updatedPayment = this.mapPayment(result.rows[0]);

      const premiumPackage = await this.getPremiumPackageById(payment.premium_package_id);
      if (premiumPackage) {
        await this.addPremiumToUser(payment.user_id, premiumPackage.tier, premiumPackage.duration_days);
      }

      Logger.info(`Payment processed: ${paymentId}`);
      return updatedPayment;
    } catch (error) {
      await this.failPayment(paymentId, error instanceof Error ? error.message : 'Unknown error');
      Logger.error('Payment processing error', error);
      throw new BadRequestException('Failed to process payment');
    }
  }

  async createVoucher(
    tier: PremiumTier,
    durationDays: number,
    count: number = 1,
    maxUses?: number,
    expiresIn?: number
  ): Promise<PremiumVoucher[]> {
    const vouchers: PremiumVoucher[] = [];
    const expiryDate = DateUtil.addDays(new Date(), expiresIn || 30);

    try {
      for (let i = 0; i < count; i++) {
        const voucherId = DbUtil.generateId('vouch_');
        const code = this.generateVoucherCode();

        const result = await this.pool.query(
          `INSERT INTO premium_vouchers (id, code, tier, duration_days, used_count, max_uses, expires_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [voucherId, code, tier, durationDays, 0, maxUses, expiryDate, new Date()]
        );

        vouchers.push(this.mapVoucher(result.rows[0]));
      }

      Logger.info(`Created ${count} vouchers for tier ${tier}`);
      return vouchers;
    } catch (error) {
      Logger.error('Voucher creation error', error);
      throw new BadRequestException('Failed to create vouchers');
    }
  }

  async redeemVoucher(userId: string, code: string): Promise<PremiumVoucher> {
    try {
      const voucherResult = await this.pool.query(
        'SELECT * FROM premium_vouchers WHERE code = $1',
        [code]
      );

      if (voucherResult.rows.length === 0) {
        throw new NotFoundException('Voucher not found');
      }

      const voucher = voucherResult.rows[0];

      if (DateUtil.isExpired(voucher.expires_at)) {
        throw new BadRequestException('Voucher has expired');
      }

      if (voucher.max_uses && voucher.used_count >= voucher.max_uses) {
        throw new BadRequestException('Voucher has reached maximum uses');
      }

      const result = await this.pool.query(
        `UPDATE premium_vouchers SET used_count = used_count + 1 WHERE code = $1 RETURNING *`,
        [code]
      );

      await this.addPremiumToUser(userId, voucher.tier, voucher.duration_days);

      Logger.info(`Voucher redeemed: ${code} for user ${userId}`);
      return this.mapVoucher(result.rows[0]);
    } catch (error) {
      Logger.error(`Voucher redemption error: ${code}`, error);
      throw new BadRequestException(error instanceof Error ? error.message : 'Failed to redeem voucher');
    }
  }

  async giftPremium(
    senderId: string,
    receiverId: string,
    tier: PremiumTier,
    durationDays: number,
    message?: string
  ): Promise<GiftPremium> {
    const giftId = DbUtil.generateId('gift_');
    const now = new Date();

    try {
      const result = await this.pool.query(
        `INSERT INTO gift_premiums (id, sender_id, receiver_id, tier, duration_days, message, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [giftId, senderId, receiverId, tier, durationDays, message, now]
      );

      Logger.info(`Premium gifted from ${senderId} to ${receiverId}`);
      return this.mapGift(result.rows[0]);
    } catch (error) {
      Logger.error('Gift creation error', error);
      throw new BadRequestException('Failed to create gift');
    }
  }

  async claimGift(giftId: string, userId: string): Promise<GiftPremium> {
    const giftResult = await this.pool.query(
      'SELECT * FROM gift_premiums WHERE id = $1',
      [giftId]
    );

    if (giftResult.rows.length === 0) {
      throw new NotFoundException('Gift not found');
    }

    const gift = giftResult.rows[0];

    if (gift.receiver_id !== userId) {
      throw new BadRequestException('This gift is not for you');
    }

    if (gift.claimed_at) {
      throw new BadRequestException('Gift has already been claimed');
    }

    try {
      await this.addPremiumToUser(userId, gift.tier, gift.duration_days);

      const result = await this.pool.query(
        `UPDATE gift_premiums SET claimed_at = $1 WHERE id = $2 RETURNING *`,
        [new Date(), giftId]
      );

      Logger.info(`Gift claimed: ${giftId} by user ${userId}`);
      return this.mapGift(result.rows[0]);
    } catch (error) {
      Logger.error(`Gift claim error: ${giftId}`, error);
      throw new BadRequestException('Failed to claim gift');
    }
  }

  async getPaymentHistory(userId: string, limit: number = 50): Promise<Payment[]> {
    try {
      const result = await this.pool.query(
        `SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
        [userId, limit]
      );

      return result.rows.map(row => this.mapPayment(row));
    } catch (error) {
      Logger.error(`Error getting payment history for user ${userId}`, error);
      return [];
    }
  }

  async getRevenue(startDate?: Date, endDate?: Date): Promise<number> {
    const start = startDate || DateUtil.addDays(new Date(), -30);
    const end = endDate || new Date();

    try {
      const result = await this.pool.query(
        `SELECT SUM(amount) as total FROM payments 
         WHERE status = $1 AND completed_at BETWEEN $2 AND $3`,
        [PaymentStatus.COMPLETED, start, end]
      );

      return parseInt(result.rows[0].total || 0, 10);
    } catch (error) {
      Logger.error('Error calculating revenue', error);
      return 0;
    }
  }

  async getConversionRate(): Promise<number> {
    try {
      const totalUsersResult = await this.pool.query('SELECT COUNT(*) as count FROM users');
      const premiumUsersResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM users WHERE premium_tier != $1',
        ['none']
      );

      const totalUsers = parseInt(totalUsersResult.rows[0].count, 10);
      const premiumUsers = parseInt(premiumUsersResult.rows[0].count, 10);

      return totalUsers > 0 ? (premiumUsers / totalUsers) * 100 : 0;
    } catch (error) {
      Logger.error('Error calculating conversion rate', error);
      return 0;
    }
  }

  private async findPaymentById(id: string): Promise<Payment | null> {
    try {
      const result = await this.pool.query('SELECT * FROM payments WHERE id = $1', [id]);
      return result.rows[0] ? this.mapPayment(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error finding payment ${id}`, error);
      return null;
    }
  }

  private async getPremiumPackageById(id: string): Promise<PremiumPackage | null> {
    try {
      const result = await this.pool.query('SELECT * FROM premium_packages WHERE id = $1', [id]);
      return result.rows[0] ? this.mapPremiumPackage(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error finding premium package ${id}`, error);
      return null;
    }
  }

  private async addPremiumToUser(userId: string, tier: PremiumTier, durationDays: number): Promise<void> {
    try {
      const premiumUntil = DateUtil.addDays(new Date(), durationDays);
      await this.pool.query(
        `UPDATE users SET premium_tier = $1, premium_until = $2, updated_at = $3 WHERE id = $4`,
        [tier, premiumUntil, new Date(), userId]
      );

      Logger.info(`Premium added to user ${userId}: ${tier} for ${durationDays} days`);
    } catch (error) {
      Logger.error(`Error adding premium to user ${userId}`, error);
    }
  }

  private async failPayment(paymentId: string, reason: string): Promise<void> {
    try {
      await this.pool.query(
        `UPDATE payments SET status = $1, updated_at = $2 WHERE id = $3`,
        [PaymentStatus.FAILED, new Date(), paymentId]
      );
    } catch (error) {
      Logger.error(`Error failing payment ${paymentId}`, error);
    }
  }

  private async validatePaymePayment(data: any): Promise<boolean> {
    try {
      const response = await axios.default.post(
        'https://checkout.paycom.uz/api/verify',
        data,
        {
          headers: {
            'X-Auth': process.env.PAYME_MERCHANT_ID || ''
          }
        }
      );
      return response.data.success;
    } catch (error) {
      Logger.error('Payme validation error', error);
      return false;
    }
  }

  private async validateClickPayment(data: any): Promise<boolean> {
    const signature = crypto
      .createHmac('md5', process.env.CLICK_SECRET_KEY || '')
      .update(`${data.click_trans_id}${process.env.CLICK_MERCHANT_ID}${data.merchant_trans_id}${process.env.CLICK_SECRET_KEY}`)
      .digest('hex');

    return signature === data.sign_string;
  }

  private async validateCryptoPayment(data: any): Promise<boolean> {
    try {
      const response = await axios.default.get(
        `https://api.blockchain.com/v3/payments/${data.payment_id}`,
        {
          headers: {
            'Authorization': `Bearer ${process.env.CRYPTO_API_KEY}`
          }
        }
      );
      return response.data.status === 'COMPLETED';
    } catch (error) {
      Logger.error('Crypto validation error', error);
      return false;
    }
  }

  private generateVoucherCode(): string {
    return (Math.random().toString(36).substring(2, 8) + Math.random().toString(36).substring(2, 8)).toUpperCase();
  }

  private mapPayment(row: any): Payment {
    return {
      id: row.id,
      user_id: row.user_id,
      amount: row.amount,
      currency: row.currency,
      provider: row.provider,
      status: row.status,
      transaction_id: row.transaction_id,
      premium_package_id: row.premium_package_id,
      created_at: row.created_at,
      completed_at: row.completed_at
    };
  }

  private mapPremiumPackage(row: any): PremiumPackage {
    return {
      id: row.id,
      tier: row.tier,
      name: row.name,
      description: row.description,
      price: row.price,
      currency: row.currency,
      duration_days: row.duration_days,
      features: row.features || []
    };
  }

  private mapVoucher(row: any): PremiumVoucher {
    return {
      id: row.id,
      code: row.code,
      tier: row.tier,
      duration_days: row.duration_days,
      used_count: row.used_count,
      max_uses: row.max_uses,
      expires_at: row.expires_at,
      created_at: row.created_at
    };
  }

  private mapGift(row: any): GiftPremium {
    return {
      id: row.id,
      sender_id: row.sender_id,
      receiver_id: row.receiver_id,
      tier: row.tier,
      duration_days: row.duration_days,
      message: row.message,
      claimed_at: row.claimed_at,
      created_at: row.created_at
    };
  }
}
