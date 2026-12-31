import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from './decorators/public.decorator';
import { OutputSigninDto } from './dto/update-signin.dto';
import {
  clearRefreshToken,
  readRefreshToken,
  writeRefreshToken,
} from './refresh-token-cookie';
import { SessionsService } from './sessions.service';

/** Publicas porque a credencial aqui e o cookie, e nao o token de acesso. */
@Controller('auth')
@ApiTags('Auth')
@Public()
export class AuthController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OutputSigninDto })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OutputSigninDto> {
    const { accessToken, refreshToken } = await this.sessionsService.refresh(
      readRefreshToken(request),
    );
    writeRefreshToken(response, refreshToken);
    return { accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.sessionsService.close(readRefreshToken(request));
    clearRefreshToken(response);
  }
}
