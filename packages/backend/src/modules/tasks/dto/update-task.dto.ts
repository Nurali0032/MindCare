import { PartialType } from '@nestjs/swagger';
import { CreateTaskDto } from './create-task.dto';

/** All fields optional — used by PATCH /tasks/:id. */
export class UpdateTaskDto extends PartialType(CreateTaskDto) {}
