import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { SigninService } from './signin.service';
import { CreateSigninDto } from './dto/create-signin.dto';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { OutputSigninDto } from './dto/update-signin.dto';
import { Public } from './decorators/public.decorator';

@Controller('signin')
@ApiTags('Signin')
@Public()
export class SigninController {
  constructor(private readonly signinService: SigninService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @ApiOkResponse({ type: OutputSigninDto })
  async create(@Body() createSigninDto: CreateSigninDto) {
    return this.signinService.create(createSigninDto);
  }
}
