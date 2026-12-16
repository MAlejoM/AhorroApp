import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { ForbiddenError } from '@ahorroapp/core';

export const REFRESH_COOKIE_NAME = 'ahorro_rt';

export function signCookieValue(value: string, secret: string): string {
  const sig = crypto.createHmac('sha256', secret).update(value).digest('base64url');
  return `${value}.${sig}`;
}

export function verifyCookieValue(signedValue: string, secret: string): string | null {
  const dotIdx = signedValue.lastIndexOf('.');
  if (dotIdx <= 0) {
    return null;
  }
  const value = signedValue.slice(0, dotIdx);
  const providedSig = signedValue.slice(dotIdx + 1);
  if (!value || !providedSig) {
    return null;
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(value).digest('base64url');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf) ? value : null;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function readSignedRefreshCookie(req: Request, secret: string): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawCookie = cookies[REFRESH_COOKIE_NAME];
  if (!rawCookie) {
    return null;
  }
  return verifyCookieValue(rawCookie, secret);
}

export function setRefreshCookie(
  res: Response,
  rawToken: string,
  options: { secret: string; isProduction: boolean; maxAgeMs: number },
): void {
  const signed = signCookieValue(rawToken, options.secret);
  res.cookie(REFRESH_COOKIE_NAME, signed, {
    httpOnly: true,
    secure: options.isProduction,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: options.maxAgeMs,
  });
}

export function clearRefreshCookie(res: Response, isProduction: boolean): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/api/auth',
  });
}

export function assertValidCookieOrigin(req: Request, allowedOrigins: string[]): void {
  const origin = req.header('origin');
  if (origin) {
    if (!allowedOrigins.includes(origin)) {
      throw new ForbiddenError('Origen no autorizado para sesion con cookie', 'CSRF_ORIGIN_DENIED');
    }
    return;
  }

  const referer = req.header('referer');
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (allowedOrigins.includes(refOrigin)) {
        return;
      }
    } catch {
      // Referer malformado rechazado abajo
    }
  }

  throw new ForbiddenError('Header Origin requerido para sesion con cookie', 'CSRF_ORIGIN_REQUIRED');
}
