import { Controller, Get, Header } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from './signin/decorators/public.decorator';

@Controller()
@Public()
export class AppController {
  constructor(private readonly configService: ConfigService) {}

  @Get('/healthcheck')
  @Header('Cache-Control', 'no-store')
  getHealth() {
    return {
      status: 'UP',
      // Tag do deploy, gravada na imagem (Dockerfile)
      version: this.configService.get<string>('APP_VERSION') || 'dev',
    };
  }
}
