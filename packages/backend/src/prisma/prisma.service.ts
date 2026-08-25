import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Prisma ORM client exposed as a NestJS provider.
 * Connects on module init and disconnects gracefully on shutdown.
 * Registered globally by `PrismaModule`, so it can be injected anywhere.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  /** Establishes the database connection when the module starts. */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** Closes the database connection during graceful shutdown. */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
