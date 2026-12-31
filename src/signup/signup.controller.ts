import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { SignupService } from './signup.service';
import { CheckSignupInviteDto } from './dto/check-signup-invite.dto';
import { CreateSignupDto } from './dto/create-signup.dto';
import { SignupInvitesService } from './signup-invites.service';
import { ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { OutputSignupDto } from './dto/output-signup.dto';
import { Public } from 'src/signin/decorators/public.decorator';

@Controller('signup')
@ApiTags('Signup')
@Public()
export class SignupController {
  constructor(
    private readonly signupService: SignupService,
    private readonly invitesService: SignupInvitesService,
  ) {}

  /** POST para que o codigo do convite nao apareca na URL nem nos logs. */
  @Post('check-invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  async checkInvite(@Body() { inviteToken }: CheckSignupInviteDto) {
    await this.invitesService.check(inviteToken);
  }

  @Post()
  @ApiCreatedResponse({ type: OutputSignupDto })
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createSignupDto: CreateSignupDto) {
    return this.signupService.create(createSignupDto);
  }
}
