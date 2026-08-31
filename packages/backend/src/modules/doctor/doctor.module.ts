import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module';
import { DoctorController } from './doctor.controller';
import { DoctorService } from './doctor.service';

@Module({
  imports: [UsersModule],
  controllers: [DoctorController],
  providers: [DoctorService],
})
export class DoctorModule {}
