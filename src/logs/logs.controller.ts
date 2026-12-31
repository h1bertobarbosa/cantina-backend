import { Controller, Get, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/signin/decorators/roles.decorator';
import { QueryLogDto } from './dto/query-log.dto';
import { LogsService } from './logs.service';

@ApiTags('logs')
@ApiBearerAuth()
@Controller('logs')
@Roles('auditor')
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Get('accounts')
  async findAccounts() {
    return this.logsService.findAccounts();
  }

  @Get()
  @HttpCode(HttpStatus.PARTIAL_CONTENT)
  async findAll(@Query() query: QueryLogDto) {
    return this.logsService.findAll(new QueryLogDto(query));
  }
}
