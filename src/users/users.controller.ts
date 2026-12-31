import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  Delete,
  Put,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Roles, RolesOrSelf } from 'src/signin/decorators/roles.decorator';
import { User, UserSession } from 'src/signin/decorators/user.decorator';
import { QueryUserDto } from './dto/query-user.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdatePasswordUserDto } from './dto/update-password-user.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles('admin', 'auditor')
  async create(
    @User() user: UserSession,
    @Body() createUserDto: CreateUserDto,
  ) {
    return this.usersService.create({
      ...createUserDto,
      accountId: user.accountId,
    });
  }

  @Get()
  @HttpCode(HttpStatus.PARTIAL_CONTENT)
  async findAll(@User() user: UserSession, @Query() query: QueryUserDto) {
    return this.usersService.findAll({ ...query, accountId: user.accountId });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @User() user: UserSession,
  ) {
    return this.usersService.findOne({
      id,
      accountId: user.accountId,
    });
  }

  @Put(':id')
  @Roles('admin', 'auditor')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateUserDto: UpdateUserDto,
    @User() user: UserSession,
  ) {
    return this.usersService.update(
      { ...updateUserDto, id, accountId: user.accountId },
      user.sub,
    );
  }

  @Patch(':id/change-password')
  @RolesOrSelf('admin', 'auditor')
  async updatePassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateUserDto: UpdatePasswordUserDto,
    @User() user: UserSession,
  ) {
    return this.usersService.updatePassword(
      { ...updateUserDto, id, accountId: user.accountId },
      user,
    );
  }

  @Patch(':id/status')
  @Roles('admin', 'auditor')
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { active }: UpdateUserStatusDto,
    @User() user: UserSession,
  ) {
    return this.usersService.updateStatus({
      id,
      accountId: user.accountId,
      currentUserId: user.sub,
      active,
    });
  }

  @Delete(':id')
  @Roles('admin', 'auditor')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @User() user: UserSession,
  ) {
    await this.usersService.remove({
      id,
      accountId: user.accountId,
      currentUserId: user.sub,
    });
  }
}
