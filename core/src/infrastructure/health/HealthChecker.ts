import type { HealthResponseDTO } from '@ahorroapp/shared';
import type { AppPrismaClient } from '../prisma/client';
import type { LogsPrismaClient } from '../prisma/logs-client';

export interface IHealthChecker {
  check(): Promise<HealthResponseDTO>;
}

export class PrismaHealthChecker implements IHealthChecker {
  private readonly prisma: AppPrismaClient;
  private readonly logsPrisma: LogsPrismaClient;
  private readonly version: string;

  constructor(prisma: AppPrismaClient, logsPrisma: LogsPrismaClient, version = '0.1.0') {
    this.prisma = prisma;
    this.logsPrisma = logsPrisma;
    this.version = version;
  }

  public async check(): Promise<HealthResponseDTO> {
    const [dbUp, logsDbUp] = await Promise.all([
      this.ping(() => this.prisma.$queryRaw`SELECT 1`),
      this.ping(() => this.logsPrisma.$queryRaw`SELECT 1`),
    ]);

    return {
      status: dbUp && logsDbUp ? 'ok' : 'degraded',
      db: dbUp ? 'up' : 'down',
      logsDb: logsDbUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
      version: this.version,
    };
  }

  private async ping(queryFn: () => Promise<unknown>): Promise<boolean> {
    try {
      await queryFn();
      return true;
    } catch {
      return false;
    }
  }
}
