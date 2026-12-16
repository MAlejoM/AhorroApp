import type { NextFunction, Request, Response } from 'express';
import type { IHealthChecker } from '@ahorroapp/core';

export class HealthController {
  private readonly healthChecker: IHealthChecker;

  constructor(healthChecker: IHealthChecker) {
    this.healthChecker = healthChecker;
  }

  public live = (_req: Request, res: Response): void => {
    const payload = this.healthChecker.live
      ? this.healthChecker.live()
      : {
          status: 'ok' as const,
          timestamp: new Date().toISOString(),
          version: '0.1.0',
        };
    res.status(200).json(payload);
  };

  public check = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const health = await this.healthChecker.check();
      const statusCode = health.status === 'ok' ? 200 : 503;
      res.status(statusCode).json(health);
    } catch (error) {
      next(error);
    }
  };
}
