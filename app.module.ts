import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { RedisService } from './redis.service';
import { AuthService } from './auth.service';
import { AuthController } from './controllers/auth.controller';
import { GatewayController } from './controllers/gateway.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { AuthMiddleware } from './middleware/auth.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env'
    }),
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'your-secret-key',
      signOptions: { expiresIn: '24h' }
    }),
    PassportModule
  ],
  controllers: [AuthController, GatewayController],
  providers: [
    AuthService,
    RedisService,
    JwtStrategy,
    RateLimitMiddleware,
    AuthMiddleware
  ],
  exports: [AuthService, RedisService, JwtModule]
})
export class AppModule {}
