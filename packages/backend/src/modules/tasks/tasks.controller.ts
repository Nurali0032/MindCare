import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Role, Task } from '@prisma/client';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { FindTasksQueryDto } from './dto/find-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

/**
 * Care-task endpoints.
 */
@ApiTags('tasks')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  /**
   * Lists tasks of a patient. Supports `?date=YYYY-MM-DD`,
   * `?done=true|false` and `?category=PILL|WALK|MEAL|OTHER` filters.
   */
  @Get(':patientId')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'List tasks for a patient' })
  async findByPatient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query() query: FindTasksQueryDto,
  ): Promise<Task[]> {
    return this.tasksService.findByPatient(user, patientId, query);
  }

  /** Creates a task and schedules its reminder (family/doctor only). */
  @Post()
  @Roles(Role.FAMILY, Role.DOCTOR)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a care task (FAMILY/DOCTOR only)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTaskDto,
  ): Promise<Task> {
    return this.tasksService.create(dto, user);
  }

  /** Updates a mutable task (creator/family/doctor). */
  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a task' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<Task> {
    return this.tasksService.update(id, dto, userId);
  }

  /** Marks a task as done (the patient themself). */
  @Patch(':id/done')
  @Roles(Role.PATIENT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark task as done (PATIENT only)' })
  async markDone(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<Task> {
    return this.tasksService.markDone(id, userId);
  }

  /** Deletes a task and cancels its reminders (family/doctor). */
  @Delete(':id')
  @Roles(Role.FAMILY, Role.DOCTOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a task (FAMILY/DOCTOR only)' })
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    await this.tasksService.delete(id, userId);
  }
}
