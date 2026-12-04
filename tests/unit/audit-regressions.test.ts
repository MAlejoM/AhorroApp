import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { AllocationRule, createAppLogger, Money, SavingsPlan, ValidationError } from '@ahorroapp/core';
import { requireParam } from '@ahorroapp/back/src/middlewares/authMiddleware';
import { createErrorHandler } from '@ahorroapp/back/src/middlewares/errorHandler';

describe('Phase 2 Audit Regressions', () => {
  it('requireParam enforces strict UUID v4 format and throws ValidationError (400)', () => {
    const badReq = { params: { workspaceId: '------------------------------------' } } as unknown as Request;
    expect(() => requireParam(badReq, 'workspaceId')).toThrowError(ValidationError);

    const goodReq = {
      params: { workspaceId: '550e8400-e29b-41d4-a716-446655440000' },
    } as unknown as Request;
    expect(requireParam(goodReq, 'workspaceId')).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  it('errorHandler maps Prisma P2002 unique constraint error to 409 Conflict', () => {
    const appLogger = createAppLogger({ level: 'error', console: false, logToDb: false });
    const handler = createErrorHandler(appLogger.logger, true);

    let capturedStatus = 0;
    let capturedBody: unknown;
    const res = {
      status(code: number) {
        capturedStatus = code;
        return this;
      },
      json(body: unknown) {
        capturedBody = body;
      },
    } as unknown as Response;

    handler({ code: 'P2002', message: 'Unique constraint failed' }, {} as Request, res, () => {});

    expect(capturedStatus).toBe(409);
    expect((capturedBody as { error: { code: string } }).error.code).toBe('RESOURCE_ALREADY_EXISTS');
  });

  it('evaluates USD SavingsPlan progress with converted liquid reserve without CURRENCY_MISMATCH', () => {
    const rule = AllocationRule.create({ fixedPct: '20', freeSpendingPct: '15', savingsPct: '65' });
    const plan = SavingsPlan.reconstitute('plan-usd', {
      workspaceId: 'ws-usd',
      stage: 'BUILDING_EMERGENCY_FUND',
      targetEmergencyMonths: 4,
      fixedExpensesReference: Money.from('500', 'USD'),
      rule,
    });

    const liquidArsAsUsd = Money.from('3236000', 'ARS').convert('1618', 'USD', 'DIVIDE');
    plan.evaluateProgress(liquidArsAsUsd, Money.zero('USD'));

    expect(plan.stage).toBe('DIVERSIFYING');
  });
});
