import { PrismaClient as GeneratedLogsPrismaClient } from '.prisma/logs-client';

export function createLogsPrismaClient(logsDatabaseUrl?: string): GeneratedLogsPrismaClient {
  return new GeneratedLogsPrismaClient(
    logsDatabaseUrl
      ? {
          datasources: {
            db: { url: logsDatabaseUrl },
          },
        }
      : undefined,
  );
}

export type LogsPrismaClient = GeneratedLogsPrismaClient;
