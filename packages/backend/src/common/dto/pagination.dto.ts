import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

/** Standard pagination metadata returned alongside list endpoints.
 *  `page`/`total` are set for offset pagination; `nextCursor` for
 *  cursor-based pagination (mutually exclusive styles). */
export interface PaginationMeta {
  page?: number;
  limit: number;
  total?: number;
  totalPages?: number;
  /** Id of the last item — pass as `cursor` to fetch the next page. */
  nextCursor?: string | null;
}

/** Standard paginated list response body (before envelope wrapping). */
export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

/**
 * Shared query parameters for paginated endpoints.
 */
export class PaginationDto {
  /** Page number, starting at 1. */
  @ApiPropertyOptional({ minimum: 1, default: 1, example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  /** Number of items per page (1–100). */
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20, example: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  /** Field name to sort by (optional). */
  @ApiPropertyOptional({ example: 'createdAt', required: false })
  @IsOptional()
  @IsString()
  sortBy?: string;

  /** Sort direction. */
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';

  /**
   * Optional keyset-cursor (id of the last item of the previous page).
   * When provided, offset paging is bypassed entirely.
   */
  @ApiPropertyOptional({ example: 'b3c1…', required: false })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  /**
   * Number of rows to skip for the current page.
   */
  get skip(): number {
    return (this.page - 1) * this.limit;
  }
}
