import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '@ahorroapp/core';

const MAX_PAST_DRIFT_SECONDS = 300;
const MAX_FUTURE_SKEW_SECONDS = 30;

export interface RequestWithRawBody extends Request {
  rawBody?: string;
}

export function computeCronSignature(
  secret: string,
  timestampSeconds: string,
  method: string,
  originalUrl: string,
  rawBody: string,
): string {
  const payload = `${timestampSeconds}.${method.toUpperCase()}.${originalUrl}.${rawBody}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function createCronGuard(
  cronSecret: string,
  nowSecondsFn: () => number = () => Math.floor(Date.now() / 1000),
) {
  const seenSignatures = new Map<string, number>();

  const purgeExpired = (now: number): void => {
    for (const [sig, expiresAt] of seenSignatures.entries()) {
      if (expiresAt <= now) {
        seenSignatures.delete(sig);
      }
    }
  };

  return (req: RequestWithRawBody, _res: Response, next: NextFunction): void => {
    const timestampHeader = req.header('x-cron-timestamp');
    const signatureHeader = req.header('x-cron-signature');

    if (!timestampHeader || !signatureHeader) {
      next(new UnauthorizedError('Faltan headers de autenticacion Cron', 'CRON_AUTH_MISSING'));
      return;
    }

    if (!/^\d+$/.test(timestampHeader.trim())) {
      next(new UnauthorizedError('Timestamp Cron invalido', 'CRON_TIMESTAMP_INVALID'));
      return;
    }

    const requestTs = Number.parseInt(timestampHeader.trim(), 10);
    const now = nowSecondsFn();
    const ageSeconds = now - requestTs;

    if (ageSeconds > MAX_PAST_DRIFT_SECONDS || ageSeconds < -MAX_FUTURE_SKEW_SECONDS) {
      next(new UnauthorizedError('Ventana anti-replay de Cron expirada', 'CRON_REPLAY_EXPIRED'));
      return;
    }

    const normalizedSignature = signatureHeader.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(normalizedSignature)) {
      next(new UnauthorizedError('Firma Cron invalida', 'CRON_SIGNATURE_INVALID'));
      return;
    }

    const rawBody = req.rawBody ?? '';
    const expected = computeCronSignature(
      cronSecret,
      timestampHeader.trim(),
      req.method,
      req.originalUrl,
      rawBody,
    );

    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(normalizedSignature, 'hex');

    if (
      expectedBuf.length !== 32 ||
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      next(new UnauthorizedError('Firma Cron invalida', 'CRON_SIGNATURE_INVALID'));
      return;
    }

    purgeExpired(now);
    const seenKey = `${timestampHeader.trim()}:${normalizedSignature}`;
    if (seenSignatures.has(seenKey)) {
      next(new UnauthorizedError('Firma Cron ya utilizada (replay)', 'CRON_REPLAY_DETECTED'));
      return;
    }
    seenSignatures.set(seenKey, requestTs + MAX_PAST_DRIFT_SECONDS + MAX_FUTURE_SKEW_SECONDS);

    next();
  };
}
