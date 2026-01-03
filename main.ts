import { NestFactory } from '@nestjs/core';
import { ValidationPipe, HttpExceptionFilter, LoggerService } from '@nestjs/common';
import * as helmet from 'helmet';
import * as cors from 'cors';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { Logger } from './utils/logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { 
    cors: true,
    bodyParser: false // Disable default body parser to use our custom one
  });

  // Set file upload size limit to 200GB (200000MB)
  app.use(json({ limit: '200000mb' }));
  app.use(urlencoded({ extended: true, limit: '200000mb' }));
  
  app.use(helmet());
  app.use(cors({
    origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
    credentials: true
  }));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true
    })
  );

  const port = process.env.PORT || 3000;
  await app.listen(port);

  Logger.info(`Gateway API running on port ${port}`);
}

bootstrap().catch(error => {
  Logger.error('Failed to bootstrap application', error);
  process.exit(1);
});
