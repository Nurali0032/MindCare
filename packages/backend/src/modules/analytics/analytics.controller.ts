import { Controller, Get, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { AnalyticsService } from './analytics.service';
import { AnalyticsOverviewQueryDto } from './dto/analytics.dto';

@ApiTags('analytics')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Aggregate research overview (admin allow-list only)' })
  async overview(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AnalyticsOverviewQueryDto,
  ) {
    this.analyticsService.assertAdmin(user.id);
    return this.analyticsService.getOverview(query.days);
  }
}
