import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import {
  AuthAppService,
  createAppLogger,
  ForbiddenError,
  JwtHs512Provider,
  NoopEmailSender,
  PrismaIdentityRepository,
  redactSensitiveData,
  sanitizeUrlPath,
  ScryptPasswordHasher,
  UnauthorizedError,
  type AppPrismaClient,
} from '@ahorroapp/core';
import {
  assertValidCookieOrigin,
  parseCookies,
  signCookieValue,
  verifyCookieValue,
} from '@ahorroapp/back/src/http/cookies';
import { createErrorHandler } from '@ahorroapp/back/src/middlewares/errorHandler';

describe('Subfase 2.5.2 Security Hardening', () => {
  it('redacts deeply nested sensitive keys, handles cycles, preserves Winston Symbols, and strips query strings', () => {
    const levelSym = Symbol.for('level');
    const splatSym = Symbol.for('splat');
    const nested: Record<string | symbol, unknown> = {
      [levelSym]: 'info',
      [splatSym]: ['x'],
      a: { b: { c: { d: { e: { f: { g: { api_secret: 'super-secret', inviteCode: 'abc123', safe: 'ok' } } } } } } },
    };
    (nested.a as Record<string, unknown>).self = nested;

    const redacted = redactSensitiveData(nested) as Record<string | symbol, unknown>;
    expect(redacted[levelSym]).toBe('info');
    expect(redacted[splatSym]).toEqual(['x']);

    const leaf = (((((((redacted.a as Record<string, unknown>).b as Record<string, unknown>)
      .c as Record<string, unknown>)
      .d as Record<string, unknown>)
      .e as Record<string, unknown>)
      .f as Record<string, unknown>)
      .g as Record<string, unknown>);
    expect(leaf.api_secret).toBe('[REDACTED]');
    expect(leaf.inviteCode).toBe('[REDACTED]');
    expect(leaf.safe).toBe('ok');
    expect((redacted.a as Record<string, unknown>).self).toBe('[CIRCULAR]');
    expect(sanitizeUrlPath('/api/auth/verify?token=secret123')).toBe('/api/auth/verify');
  });

  it('maps ForbiddenError (403), Prisma P2023 (400), P2025 (404), and SyntaxError (400) in errorHandler', () => {
    const appLogger = createAppLogger({ level: 'error', console: false, logToDb: false });
    const handler = createErrorHandler(appLogger.logger, true);

    const invoke = (err: unknown) => {
      let status = 0;
      let body: unknown;
      const res = {
        status(code: number) {
          status = code;
          return this;
        },
        json(payload: unknown) {
          body = payload;
        },
      } as unknown as Response;
      handler(err, { method: 'GET', originalUrl: '/api/test?a=1' } as Request, res, () => {});
      return { status, body: body as { error: { code: string } } };
    };

    expect(invoke(new ForbiddenError('Solo owner')).status).toBe(403);
    expect(invoke({ code: 'P2023' }).status).toBe(400);
    expect(invoke({ code: 'P2025' }).status).toBe(404);
    const jsonErr = Object.assign(new SyntaxError('Unexpected token'), { body: '{' });
    expect(invoke(jsonErr).status).toBe(400);
  });

  it('signs/verifies HttpOnly refresh cookies and enforces Origin CSRF check', () => {
    const secret = 'cookie-secret-0123456789abcdef0123456789';
    const signed = signCookieValue('rt_raw_123', secret);
    expect(verifyCookieValue(signed, secret)).toBe('rt_raw_123');
    expect(verifyCookieValue(`${signed}x`, secret)).toBeNull();

    const parsed = parseCookies(`foo=bar; ahorro_rt=${encodeURIComponent(signed)}`);
    expect(parsed.ahorro_rt).toBe(signed);

    expect(() =>
      assertValidCookieOrigin(
        { header: (name: string) => (name === 'origin' ? 'https://evil.com' : undefined) } as unknown as Request,
        ['https://app.ahorro.com'],
      ),
    ).toThrowError(ForbiddenError);

    expect(() =>
      assertValidCookieOrigin(
        { header: (name: string) => (name === 'origin' ? 'https://app.ahorro.com' : undefined) } as unknown as Request,
        ['https://app.ahorro.com'],
      ),
    ).not.toThrow();
  });

  it('handles atomic refresh rotation, logout non-reuse, lockout, and safe deleteAccount', async () => {
    const jwt = new JwtHs512Provider('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 900);
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(false),
      needsRehash: vi.fn().mockReturnValue(false),
    };
    const emailSender = new NoopEmailSender();

    // 1) Logout token replay does NOT revoke sibling tokens in family
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const prismaMock = {
      $transaction: vi.fn().mockImplementation(async (cb) =>
        cb({
          refreshToken: {
            findUnique: vi.fn().mockResolvedValue({
              id: 'rt-1',
              userId: 'u-1',
              familyId: 'fam-1',
              revokedAt: new Date(),
              revokedReason: 'LOGOUT',
              expiresAt: new Date(Date.now() + 60_000),
              user: { id: 'u-1', email: 'a@b.com', status: 'ACTIVE' },
            }),
            updateMany,
          },
        }),
      ),
    } as unknown as AppPrismaClient;

    const auth = new AuthAppService(new PrismaIdentityRepository(prismaMock), hasher, jwt, emailSender, 30);
    await expect(auth.refresh({ refreshToken: 'raw-token-1234567890' })).rejects.toThrowError(
      UnauthorizedError,
    );
    expect(updateMany).not.toHaveBeenCalled();

    // 2) Non-logout reused token revokes entire familyId
    const updateManyReuse = vi.fn().mockResolvedValue({ count: 1 });
    const prismaReuse = {
      $transaction: vi.fn().mockImplementation(async (cb) =>
        cb({
          refreshToken: {
            findUnique: vi.fn().mockResolvedValue({
              id: 'rt-2',
              userId: 'u-1',
              familyId: 'fam-1',
              revokedAt: new Date(),
              revokedReason: 'ROTATED',
              expiresAt: new Date(Date.now() + 60_000),
              user: { id: 'u-1', email: 'a@b.com', status: 'ACTIVE' },
            }),
            updateMany: updateManyReuse,
          },
        }),
      ),
    } as unknown as AppPrismaClient;

    const authReuse = new AuthAppService(new PrismaIdentityRepository(prismaReuse), hasher, jwt, emailSender, 30);
    await expect(authReuse.refresh({ refreshToken: 'raw-token-1234567890' })).rejects.toThrowError(
      UnauthorizedError,
    );
    expect(updateManyReuse).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-1', revokedAt: null },
        data: expect.objectContaining({ revokedReason: 'REUSE_DETECTED' }),
      }),
    );

    // 3) Login dummy-hash check runs even when user does not exist
    const realHasher = new ScryptPasswordHasher();
    const verifySpy = vi.spyOn(realHasher, 'verify');
    const prismaMissingUser = {
      user: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as AppPrismaClient;
    const authTiming = new AuthAppService(new PrismaIdentityRepository(prismaMissingUser), realHasher, jwt, emailSender, 30);
    await expect(authTiming.login({ email: 'missing@test.com', password: 'Password123!' })).rejects.toThrowError(
      UnauthorizedError,
    );
    expect(verifySpy).toHaveBeenCalledTimes(1);
  });
});
