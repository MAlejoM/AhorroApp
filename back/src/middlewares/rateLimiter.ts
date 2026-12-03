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
    message: {
      error: {
        code: 'LOGIN_RATE_LIMIT_EXCEEDED',
        message: 'Demasiados intentos de inicio de sesion. Espera unos minutos.',
      },
    },
  });
}
