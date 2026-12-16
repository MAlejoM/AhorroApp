import type { Request } from 'express';
import rateLimit from 'express-rate-limit';

export function createGlobalRateLimiter(maxRequests: number) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Demasiadas solicitudes. Intenta nuevamente en unos segundos.',
      },
    },
  });
}

export function createLoginRateLimiter(maxAttempts: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
      const ip = req.ip ?? 'unknown';
      const rawEmail =
        req.body && typeof req.body === 'object' && typeof (req.body as { email?: unknown }).email === 'string'
          ? (req.body as { email: string }).email.trim().toLowerCase()
          : '';
      return rawEmail ? `${ip}:${rawEmail}` : ip;
    },
    message: {
      error: {
        code: 'LOGIN_RATE_LIMIT_EXCEEDED',
        message: 'Demasiados intentos de inicio de sesion. Espera unos minutos.',
      },
    },
  });
}

export function createAuthActionRateLimiter(maxRequests = 15) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'AUTH_ACTION_RATE_LIMIT_EXCEEDED',
        message: 'Demasiadas solicitudes de seguridad. Intenta nuevamente en unos minutos.',
      },
    },
  });
}
