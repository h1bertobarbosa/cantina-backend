import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { LoggerService, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './filters/http-exception.filter';
import { LOGGER } from './logger/logger.const';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  // A API so e alcancada pelo proxy: o IP do cliente e o ultimo que ele anota em
  // X-Forwarded-For. Os anteriores podem ser forjados e sao ignorados.
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  const logger = app.get<LoggerService>(LOGGER);
  const configService = app.get(ConfigService);
  app.enableCors({
    origin: configService.get('http.corsOrigin'),
    credentials: true,
  });
  app.useLogger(logger);
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalFilters(new HttpExceptionFilter(logger));
  if (configService.get<boolean>('http.swaggerEnabled')) {
    const config = new DocumentBuilder()
      .setTitle('Cantina')
      .setDescription('The cantina API description')
      .setVersion('1.0')
      .addTag('cantina')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('swagger', app, document);
  }
  await app.listen(3000);
}
bootstrap();
