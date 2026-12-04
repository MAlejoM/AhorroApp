import type { NextFunction, Request, Response } from 'express';
import { ApiError, DomainError, NotFoundError, UnauthorizedError, ValidationError, type ILogger } from '@ahorroapp/core';

export function createErrorHandler(logger: ILogger, isProduction: boolean) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (err instanceof ApiError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined && !isProduction ? { details: err.details } : {}),
        },
      });
      return;
    }

    if (err instanceof UnauthorizedError) {
      res.status(401).json({ error: { code: err.code, message: err.message } });
      return;
    }

    if (err instanceof NotFoundError) {
      res.status(404).json({ error: { code: err.code, message: err.message } });
      return;
    }

    if (err instanceof ValidationError || err instanceof DomainError) {
      res.status(400).json({ error: { code: err.code, message: err.message } });
      return;
    }

    if (
      err !== null &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === 'P2002'
    ) {
      res.status(409).json({
        error: {
          code: 'RESOURCE_ALREADY_EXISTS',
          message: 'El recurso ya existe',
        },
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Unexpected server error';
    logger.error('unhandled_http_error', {
      context: 'errorHandler',
      method: req.method,
      path: req.originalUrl,
      message,
    });

    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: isProduction ? 'Error interno del servidor' : message,
      },
    });
  };
}
