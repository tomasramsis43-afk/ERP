import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { SignupController } from './signup.controller';
import { SignupService } from './signup.service';
import { TrialController } from './trial.controller';
import { TrialGuard } from './trial.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [SignupController, TrialController],
  providers: [SignupService, TrialGuard],
  exports: [TrialGuard],
})
export class SignupModule {}
