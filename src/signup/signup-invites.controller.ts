import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/signin/decorators/roles.decorator';
import { User, UserSession } from 'src/signin/decorators/user.decorator';
import { CreateSignupInviteDto } from './dto/create-signup-invite.dto';
import { QuerySignupInviteDto } from './dto/query-signup-invite.dto';
import { SignupInvitesService } from './signup-invites.service';

@ApiTags('Signup')
@ApiBearerAuth()
@Controller('signup-invites')
@Roles('auditor')
export class SignupInvitesController {
  constructor(private readonly invitesService: SignupInvitesService) {}

  @Post()
  async create(
    @Body() { description }: CreateSignupInviteDto,
    @User() user: UserSession,
  ) {
    return this.invitesService.create(description, user.sub);
  }

  @Get()
  async findAll(@Query() query: QuerySignupInviteDto) {
    return this.invitesService.findAll(query);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.invitesService.remove(id);
  }
}
