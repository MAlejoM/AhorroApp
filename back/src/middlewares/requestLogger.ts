import type { NextFunction, Request, Response } from 'express';
import { redactSensitiveData, sanitizeUrlPath, type ILogger } from '@ahorroapp/core';

export interface RequestLoggerOptions {
  logger: ILogger;
  skipPaths?: string[];
}

export function createRequestLogger(options: RequestLoggerOptions) {
  const skipSet = new Set(options.skipPaths ?? ['/api/health', '/api/health/live']);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (skipSet.has(req.path)) {
      next();
      return;
    }

    const startedAt = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      options.logger.info('http_request', {
        context: 'http',
        method: req.method,
        path: sanitizeUrlPath(req.originalUrl),
        statusCode: res.statusCode,
        durationMs,
        headers: redactSensitiveData({
          authorization: req.headers.authorization,
          cookie: req.headers.cookie,
          'x-api-key': req.headers['x-api-key'],
          'x-cron-signature': req.headers['x-cron-signature'],
          'user-agent': req.headers['user-agent'],
        }),
      });
    });

    next();
  };
}
