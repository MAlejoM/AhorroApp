import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '@ahorroapp/core';
import { computeCronSignature, createCronGuard, type RequestWithRawBody } from '@ahorroapp/back/src/middlewares/cronGuard';

const CRON_SECRET = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

function mockReq(headers: Record<string, string | undefined>, rawBody = '{"job":"sync"}'): RequestWithRawBody {
  return {
    method: 'POST',
    originalUrl: '/api/internal/cron/ping',
    rawBody,
    header(name: string) {
      return headers[name.toLowerCase()];
    },
  } as unknown as RequestWithRawBody;
}

describe('CronHttpGuard', () => {
  const fixedNow = 1_700_000_000;
  const guard = createCronGuard(CRON_SECRET, () => fixedNow);

  it('allows requests with valid timestamp and HMAC signature', () => {
    const ts = String(fixedNow - 60);
    const rawBody = '{"job":"sync"}';
    const sig = computeCronSignature(CRON_SECRET, ts, 'POST', '/api/internal/cron/ping', rawBody);

    let passedError: unknown = 'NOT_CALLED';
    guard(
      mockReq({ 'x-cron-timestamp': ts, 'x-cron-signature': sig }, rawBody),
      {} as never,
      (err?: unknown) => {
        passedError = err;
      },
    );

    expect(passedError).toBeUndefined();
  });

  it('rejects missing headers, expired timestamps (>300s), and invalid signatures', () => {
    const runWith = (headers: Record<string, string | undefined>) => {
      let err: unknown;
      guard(mockReq(headers), {} as never, (e?: unknown) => {
        err = e;
      });
      return err;
    };

    expect(runWith({})).toBeInstanceOf(UnauthorizedError);

    const expiredTs = String(fixedNow - 301);
    const expiredSig = computeCronSignature(
      CRON_SECRET,
      expiredTs,
      'POST',
      '/api/internal/cron/ping',
      '{"job":"sync"}',
    );
    expect(runWith({ 'x-cron-timestamp': expiredTs, 'x-cron-signature': expiredSig })).toBeInstanceOf(
      UnauthorizedError,
    );

    const validTs = String(fixedNow);
    expect(runWith({ 'x-cron-timestamp': validTs, 'x-cron-signature': '00'.repeat(32) })).toBeInstanceOf(
      UnauthorizedError,
    );
    expect(runWith({ 'x-cron-timestamp': validTs, 'x-cron-signature': 'zz'.repeat(32) })).toBeInstanceOf(
      UnauthorizedError,
    );
  });
});
