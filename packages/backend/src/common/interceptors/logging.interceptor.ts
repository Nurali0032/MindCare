import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { AuthenticatedUser } from '../interfaces/auth.interface';
import { Observable, tap } from 'rxjs';

/**
 * Logs every incoming HTTP request with method, route, status code,
 * duration and the acting user id (when authenticated).
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  /** @inheritDoc */
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{
      method: string;
      originalUrl: string;
      user?: AuthenticatedUser;
    }>();
    const { method, originalUrl } = request;
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const response = context.switchToHttp().getResponse<{
            statusCode: number;
          }>();
          const durationMs = Date.now() - startedAt;
          const userId = request.user?.id ?? 'anonymous';
          this.logger.log(
            `${method} ${originalUrl} ${response.statusCode} ${durationMs}ms user=${userId}`,
          );
        },
        error: (error: unknown) => {
          const durationMs = Date.now() - startedAt;
          this.logger.error(
            `${method} ${originalUrl} failed after ${durationMs}ms :: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        },
      }),
    );
  }
}
