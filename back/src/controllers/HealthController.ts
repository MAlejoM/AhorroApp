import type { NextFunction, Request, Response } from 'express';
import type { IHealthChecker } from '@ahorroapp/core';

export class HealthController {
  private readonly healthChecker: IHealthChecker;

  constructor(healthChecker: IHealthChecker) {
    this.healthChecker = healthChecker;
  }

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
