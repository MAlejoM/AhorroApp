import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '@ahorroapp/core';

const MAX_DRIFT_SECONDS = 300;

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

export function createCronGuard(cronSecret: string, nowSecondsFn: () => number = () => Math.floor(Date.now() / 1000)) {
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
    const drift = Math.abs(nowSecondsFn() - requestTs);
    if (drift > MAX_DRIFT_SECONDS) {
      next(new UnauthorizedError('Ventana anti-replay de Cron expirada', 'CRON_REPLAY_EXPIRED'));
      return;
    }

    const normalizedSignature = signatureHeader.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(normalizedSignature)) {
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

    next();
  };
}
