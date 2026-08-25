import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/**
 * User profile & patient linking module.
 * `UsersService` is exported because tasks/location/activity modules
 * rely on its central `assertPatientAccess` authorization helper.
 */
@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
