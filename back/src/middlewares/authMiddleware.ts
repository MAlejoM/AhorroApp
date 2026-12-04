import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError, ValidationError, type IJwtProvider } from '@ahorroapp/core';

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    email: string;
  };
}

export function createAuthMiddleware(jwtProvider: IJwtProvider) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Token Bearer requerido', 'MISSING_BEARER_TOKEN'));
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      next(new UnauthorizedError('Token vacio', 'EMPTY_BEARER_TOKEN'));
      return;
    }

    try {
      const payload = jwtProvider.verifyAccessToken(token);
      req.auth = {
        userId: payload.sub,
        email: payload.email,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireUserId(req: AuthenticatedRequest): string {
  if (!req.auth?.userId) {
    throw new UnauthorizedError('Sesion no autenticada', 'UNAUTHENTICATED');
  }
  return req.auth.userId;
}

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function requireParam(req: Request, key: string): string {
  const value = req.params[key];
  if (!value || !UUID_REGEX.test(value)) {
    throw new ValidationError(`Parametro invalido: ${key}`, 'INVALID_UUID_PARAM');
  }
  return value;
}
