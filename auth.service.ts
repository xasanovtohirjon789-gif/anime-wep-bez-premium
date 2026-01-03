import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CreateUserRequest, LoginRequest, LoginResponse, User } from '../../shared/types';
import { HashUtil, ValidatorUtil, Logger } from '../../shared/utils';
import { RedisService } from './redis.service';
import * as axios from 'axios';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AuthService {
  private userServiceUrl = process.env.USER_SERVICE_URL || 'http://localhost:3001';

  constructor(
    private jwtService: JwtService,
    private redisService: RedisService
  ) {}

  async register(createUserRequest: CreateUserRequest): Promise<User> {
    const { username, email, password } = createUserRequest;

    if (!ValidatorUtil.isValidEmail(email)) {
      throw new BadRequestException('Invalid email format');
    }

    if (!ValidatorUtil.isValidUsername(username)) {
      throw new BadRequestException('Invalid username format (3-20 chars, alphanumeric, _, -)');
    }

    if (!ValidatorUtil.isValidPassword(password)) {
      throw new BadRequestException('Password must be 8+ chars with uppercase and numbers');
    }

    try {
      const response = await axios.default.post(`${this.userServiceUrl}/api/users/register`, {
        username,
        email,
        password: HashUtil.hashPassword(password)
      });

      Logger.info(`User registered: ${email}`);
      return response.data.data;
    } catch (error: any) {
      Logger.error('Registration error', error.response?.data || error.message);
      throw new BadRequestException(error.response?.data?.message || 'Registration failed');
    }
  }

  async login(loginRequest: LoginRequest): Promise<LoginResponse> {
    const { email, password } = loginRequest;

    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }

    try {
      const response = await axios.default.post(`${this.userServiceUrl}/api/users/login`, {
        email,
        password
      });

      const user = response.data.data;
      const accessToken = this.generateAccessToken(user);
      const refreshToken = this.generateRefreshToken(user);

      await this.redisService.set(
        `session:${user.id}:${refreshToken}`,
        { user_id: user.id, refresh_token: refreshToken },
        7 * 24 * 60 * 60
      );

      Logger.info(`User logged in: ${email}`);
      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        user
      };
    } catch (error: any) {
      Logger.error('Login error', error.response?.data || error.message);
      throw new UnauthorizedException('Invalid email or password');
    }
  }

  async refreshToken(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
    try {
      const decoded = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'refresh-secret'
      });

      const sessionData = await this.redisService.get<any>(
        `session:${decoded.sub}:${refreshToken}`
      );

      if (!sessionData) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }

      const newAccessToken = this.generateAccessToken({ id: decoded.sub });
      const newRefreshToken = this.generateRefreshToken({ id: decoded.sub });

      await this.redisService.del(`session:${decoded.sub}:${refreshToken}`);
      await this.redisService.set(
        `session:${decoded.sub}:${newRefreshToken}`,
        { user_id: decoded.sub, refresh_token: newRefreshToken },
        7 * 24 * 60 * 60
      );

      Logger.info(`Token refreshed for user: ${decoded.sub}`);
      return {
        access_token: newAccessToken,
        refresh_token: newRefreshToken
      };
    } catch (error) {
      Logger.error('Refresh token error', error);
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string, refreshToken: string): Promise<boolean> {
    try {
      const deleted = await this.redisService.del(
        `session:${userId}:${refreshToken}`
      );
      Logger.info(`User logged out: ${userId}`);
      return deleted > 0;
    } catch (error) {
      Logger.error('Logout error', error);
      return false;
    }
  }

  async validateToken(token: string): Promise<any> {
    try {
      const decoded = this.jwtService.verify(token, {
        secret: process.env.JWT_SECRET || 'your-secret-key'
      });
      return decoded;
    } catch (error) {
      Logger.error('Token validation error', error);
      throw new UnauthorizedException('Invalid token');
    }
  }

  async validateGoogleToken(googleToken: string): Promise<LoginResponse> {
    try {
      const response = await axios.default.post(
        'https://oauth2.googleapis.com/tokeninfo',
        { id_token: googleToken }
      );

      const { email, picture, name } = response.data;

      try {
        const userResponse = await axios.default.get(
          `${this.userServiceUrl}/api/users/by-email/${email}`
        );
        const user = userResponse.data.data;

        const accessToken = this.generateAccessToken(user);
        const refreshToken = this.generateRefreshToken(user);

        await this.redisService.set(
          `session:${user.id}:${refreshToken}`,
          { user_id: user.id, refresh_token: refreshToken },
          7 * 24 * 60 * 60
        );

        return {
          access_token: accessToken,
          refresh_token: refreshToken,
          user
        };
      } catch (error) {
        const newUser = await this.createGoogleUser(email, name, picture);
        const accessToken = this.generateAccessToken(newUser);
        const refreshToken = this.generateRefreshToken(newUser);

        await this.redisService.set(
          `session:${newUser.id}:${refreshToken}`,
          { user_id: newUser.id, refresh_token: refreshToken },
          7 * 24 * 60 * 60
        );

        return {
          access_token: accessToken,
          refresh_token: refreshToken,
          user: newUser
        };
      }
    } catch (error: any) {
      Logger.error('Google token validation error', error.message);
      throw new UnauthorizedException('Invalid Google token');
    }
  }

  private async createGoogleUser(email: string, name: string, picture: string): Promise<User> {
    try {
      const response = await axios.default.post(
        `${this.userServiceUrl}/api/users/register`,
        {
          email,
          username: name.replace(/\s+/g, '_').toLowerCase(),
          avatar_url: picture,
          password: HashUtil.hashPassword(HashUtil.generateRandomToken())
        }
      );
      return response.data.data;
    } catch (error: any) {
      Logger.error('Google user creation error', error.message);
      throw new BadRequestException('Failed to create user');
    }
  }

  async validateTelegramAuth(data: any): Promise<LoginResponse> {
    const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
    const userId = data.id;
    const hash = data.hash;

    const checkString = Object.keys(data)
      .filter(key => key !== 'hash')
      .sort()
      .map(key => `${key}=${data[key]}`)
      .join('\n');

    const secretKey = HashUtil.hashData(telegramBotToken);
    const computedHash = HashUtil.hashData(checkString);

    if (computedHash !== hash) {
      throw new UnauthorizedException('Invalid Telegram auth data');
    }

    try {
      const userResponse = await axios.default.get(
        `${this.userServiceUrl}/api/users/by-telegram/${userId}`
      );
      const user = userResponse.data.data;

      const accessToken = this.generateAccessToken(user);
      const refreshToken = this.generateRefreshToken(user);

      await this.redisService.set(
        `session:${user.id}:${refreshToken}`,
        { user_id: user.id, refresh_token: refreshToken },
        7 * 24 * 60 * 60
      );

      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        user
      };
    } catch (error) {
      const newUser = await this.createTelegramUser(userId, data);
      const accessToken = this.generateAccessToken(newUser);
      const refreshToken = this.generateRefreshToken(newUser);

      await this.redisService.set(
        `session:${newUser.id}:${refreshToken}`,
        { user_id: newUser.id, refresh_token: refreshToken },
        7 * 24 * 60 * 60
      );

      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        user: newUser
      };
    }
  }

  private async createTelegramUser(telegramId: string, data: any): Promise<User> {
    try {
      const response = await axios.default.post(
        `${this.userServiceUrl}/api/users/register`,
        {
          email: `telegram_${telegramId}@anime.local`,
          username: data.username || `user_${telegramId}`,
          telegram_id: telegramId,
          avatar_url: data.photo_url,
          password: HashUtil.hashPassword(HashUtil.generateRandomToken())
        }
      );
      return response.data.data;
    } catch (error: any) {
      Logger.error('Telegram user creation error', error.message);
      throw new BadRequestException('Failed to create Telegram user');
    }
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<boolean> {
    if (!ValidatorUtil.isValidPassword(newPassword)) {
      throw new BadRequestException('Password must be 8+ chars with uppercase and numbers');
    }

    try {
      const response = await axios.default.post(
        `${this.userServiceUrl}/api/users/${userId}/change-password`,
        {
          old_password: oldPassword,
          new_password: HashUtil.hashPassword(newPassword)
        }
      );

      Logger.info(`Password changed for user: ${userId}`);
      return response.data.success;
    } catch (error: any) {
      Logger.error('Change password error', error.message);
      throw new BadRequestException('Failed to change password');
    }
  }

  async resetPassword(email: string): Promise<boolean> {
    try {
      const resetToken = HashUtil.generateRandomToken();
      await this.redisService.set(
        `password_reset:${email}`,
        { token: resetToken, email },
        3600
      );

      Logger.info(`Password reset initiated for: ${email}`);
      return true;
    } catch (error) {
      Logger.error('Password reset error', error);
      return false;
    }
  }

  async confirmPasswordReset(email: string, resetToken: string, newPassword: string): Promise<boolean> {
    if (!ValidatorUtil.isValidPassword(newPassword)) {
      throw new BadRequestException('Password must be 8+ chars with uppercase and numbers');
    }

    const storedData = await this.redisService.get<any>(`password_reset:${email}`);
    if (!storedData || storedData.token !== resetToken) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    try {
      const response = await axios.default.post(
        `${this.userServiceUrl}/api/users/reset-password`,
        {
          email,
          new_password: HashUtil.hashPassword(newPassword)
        }
      );

      await this.redisService.del(`password_reset:${email}`);
      Logger.info(`Password reset confirmed for: ${email}`);
      return response.data.success;
    } catch (error: any) {
      Logger.error('Confirm password reset error', error.message);
      throw new BadRequestException('Failed to reset password');
    }
  }

  private generateAccessToken(user: any): string {
    return this.jwtService.sign(
      {
        sub: user.id,
        email: user.email,
        username: user.username,
        role: user.role || 'user',
        premium_tier: user.premium_tier
      },
      {
        secret: process.env.JWT_SECRET || 'your-secret-key',
        expiresIn: '24h'
      }
    );
  }

  private generateRefreshToken(user: any): string {
    return this.jwtService.sign(
      { sub: user.id },
      {
        secret: process.env.JWT_REFRESH_SECRET || 'refresh-secret',
        expiresIn: '7d'
      }
    );
  }
}
