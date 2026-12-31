import { Controller, Post, Body, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { SigninService } from './signin.service';
import { CreateSigninDto } from './dto/create-signin.dto';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { OutputSigninDto } from './dto/update-signin.dto';
import { Public } from './decorators/public.decorator';
import { writeRefreshToken } from './refresh-token-cookie';

@Controller('signin')
@ApiTags('Signin')
@Public()
export class SigninController {
  constructor(private readonly signinService: SigninService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @ApiOkResponse({ type: OutputSigninDto })
  async create(
    @Body() createSigninDto: CreateSigninDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OutputSigninDto> {
    const { accessToken, refreshToken } =
      await this.signinService.create(createSigninDto);
    writeRefreshToken(response, refreshToken);
    return { accessToken };
  }
}
