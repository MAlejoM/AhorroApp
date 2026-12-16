import type { HealthResponseDTO, LivenessResponseDTO } from '@ahorroapp/shared';
import type { AppPrismaClient } from '../prisma/client';
import type { LogsPrismaClient } from '../prisma/logs-client';

export interface IHealthChecker {
  check(): Promise<HealthResponseDTO>;
  live?(): LivenessResponseDTO;
}

export class PrismaHealthChecker implements IHealthChecker {
  private readonly prisma: AppPrismaClient;
  private readonly logsPrisma: LogsPrismaClient;
  private readonly version: string;
  private readonly checkLogsDb: boolean;

  constructor(
    prisma: AppPrismaClient,
    logsPrisma: LogsPrismaClient,
    version = '0.1.0',
    checkLogsDb = true,
  ) {
    this.prisma = prisma;
    this.logsPrisma = logsPrisma;
    this.version = version;
    this.checkLogsDb = checkLogsDb;
  }

  public live(): LivenessResponseDTO {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: this.version,
    };
  }

  public async check(): Promise<HealthResponseDTO> {
    const dbUp = await this.ping(() => this.prisma.$queryRaw`SELECT 1`);

    if (!this.checkLogsDb) {
      return {
        status: dbUp ? 'ok' : 'degraded',
        db: dbUp ? 'up' : 'down',
        logsDb: 'skipped',
        timestamp: new Date().toISOString(),
        version: this.version,
      };
    }

    const logsDbUp = await this.ping(() => this.logsPrisma.$queryRaw`SELECT 1`);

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
