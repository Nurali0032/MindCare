import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Custom, user-facing messages keyed by Prisma error code. */
export interface PrismaErrorMessages {
  P2002?: string;
  P2025?: string;
}

/**
 * Maps known Prisma request errors to proper HTTP exceptions:
 * - P2002 (unique constraint violation) → 409 ConflictException
 * - P2025 (record not found)            → 404 NotFoundException
 * - Connection/engine failures          → 503 ServiceUnavailableException
 *
 * Unknown errors are left untouched so callers can rethrow them.
 *
 * @param error - The caught error from a Prisma operation.
 * @param messages - Optional per-code message overrides.
 */
export function mapPrismaError(
  error: unknown,
  messages: PrismaErrorMessages = {},
): void {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError ||
    (typeof error === 'object' && error !== null && 'code' in error)
  ) {
    const prismaError = error as Prisma.PrismaClientKnownRequestError;

    switch (prismaError.code) {
      case 'P2002':
        throw new ConflictException(
          messages.P2002 ?? 'A record with these values already exists',
        );
      case 'P2025':
        throw new NotFoundException(messages.P2025 ?? 'Record not found');
      default:
        break;
    }
  }

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    throw new ServiceUnavailableException('Database is temporarily unavailable');
  }
}
