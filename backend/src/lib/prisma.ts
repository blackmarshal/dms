import { PrismaClient } from '@prisma/client';
import { logger } from './logger';

// Singleton Prisma client — prevents multiple connections in development with hot-reload
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Use stdout logging in development to avoid TS typing issues with event-mode logging
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['warn', 'error']
        : ['error'],
  });

if (process.env.NODE_ENV === 'development') {
  globalForPrisma.prisma = prisma;
}

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  logger.info('✅ Database connected');
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  logger.info('Database disconnected');
}
