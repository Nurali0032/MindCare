import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { NotificationsService } from './notifications.service';

/**
 * Notification inbox endpoints for the authenticated user.
 */
@ApiTags('notifications')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /** Paginated inbox of the current user (newest first). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List my notifications' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() pagination: PaginationDto,
  ) {
    return this.notificationsService.getUserNotifications(user.id, pagination);
  }

  /** Marks a single notification as read. */
  @Patch(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({ name: 'id', description: 'Notification id' })
  @ApiOperation({ summary: 'Mark notification as read' })
  async markRead(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ): Promise<void> {
    await this.notificationsService.markRead(id, userId);
  }

  /** Marks every notification of the current user as read. */
  @Patch('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async markAllRead(@CurrentUser('id') userId: string): Promise<void> {
    await this.notificationsService.markAllRead(userId);
  }
}
