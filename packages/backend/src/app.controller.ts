import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';

/** Liveness payload returned by GET /health. */
export interface HealthResponse {
  status: string;
  service: string;
  uptimeSeconds: number;
  timestamp: string;
}

/**
 * Unauthenticated liveness probe used by Docker/Kubernetes healthchecks.
 */
@ApiTags('health')
@SkipThrottle()
@Controller()
export class AppController {
  /** Reports service liveness. */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness probe' })
  health(): HealthResponse {
    return {
      status: 'ok',
      service: 'mindcare-backend',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
