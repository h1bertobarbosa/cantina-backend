import { Module } from '@nestjs/common';
import { SignupService } from './signup.service';
import { SignupController } from './signup.controller';
import { SignupInvitesController } from './signup-invites.controller';
import { SignupInvitesService } from './signup-invites.service';
import { LibsModule } from 'src/libs/libs.module';

@Module({
  imports: [LibsModule],
  controllers: [SignupController, SignupInvitesController],
  providers: [SignupService, SignupInvitesService],
})
export class SignupModule {}
