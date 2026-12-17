import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { resolveCorsOrigin } from './common/utils/cors-origin';
import { getLocalUploadsRoot } from './common/services/image-storage.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { SWAGGER_TAG_DEFINITIONS } from './common/swagger/swagger-tags';
import {
  ApiEnvelopeBaseDto,
  ApiErrorResponseDto,
  PaginatedMetaDto,
} from './common/swagger/api-envelope.decorator';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Sau Nginx: tin X-Forwarded-For để audit log ghi IP thật của client.
  if (process.env.TRUST_PROXY) {
    app.set(
      'trust proxy',
      process.env.TRUST_PROXY === 'true' ? true : process.env.TRUST_PROXY,
    );
  }

  // Global prefix
  app.setGlobalPrefix('api');

  app.useStaticAssets(getLocalUploadsRoot(), { prefix: '/api/uploads/' });

  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.enableCors({ origin: resolveCorsOrigin(process.env) });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global exception filter
  app.useGlobalFilters(new AllExceptionsFilter());

  // Global logging interceptor
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Swagger documentation
  if (process.env.SWAGGER_ENABLED === 'true') {
    const builder = new DocumentBuilder()
      .setTitle(process.env.SWAGGER_TITLE || 'MMO Shopping API')
      .setDescription(
        process.env.SWAGGER_DESCRIPTION ||
          'MMO Shopping Backend API (TikTok Accounts & Buff Tuong Tac)',
      )
      .setVersion(process.env.SWAGGER_VERSION || '1.0.0')
      .addBearerAuth()
      .addApiKey(
        { type: 'apiKey', name: 'X-API-Key', in: 'header' },
        'partner-api-key',
      );

    for (const tag of SWAGGER_TAG_DEFINITIONS) {
      builder.addTag(tag.name, tag.description);
    }

    const config = builder.build();

    const document = SwaggerModule.createDocument(app, config, {
      extraModels: [ApiEnvelopeBaseDto, ApiErrorResponseDto, PaginatedMetaDto],
    });
    SwaggerModule.setup(process.env.SWAGGER_PATH || 'api/docs', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    });

    console.log(
      `📚 Swagger documentation: http://localhost:${process.env.PORT || 3000}/${process.env.SWAGGER_PATH || 'api/docs'}`,
    );
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);

  console.log(`🚀 Application is running on: http://localhost:${port}/api`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
}

void bootstrap();
