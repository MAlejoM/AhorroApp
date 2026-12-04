import type { NextFunction, Response } from 'express';
import { AddQuickExpenseSchema, ReconcileFreeSpendingSchema } from '@ahorroapp/shared';
import type { IncomeAllocationAppService } from '@ahorroapp/core';
import {
  requireParam,
  requireUserId,
  type AuthenticatedRequest,
} from '../middlewares/authMiddleware';
import { parseBody } from './validation';

export class FreeSpendingController {
  private readonly incomeService: IncomeAllocationAppService;

  constructor(incomeService: IncomeAllocationAppService) {
    this.incomeService = incomeService;
  }

  public getStatus = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const status = await this.incomeService.getFreeSpendingStatus(userId, workspaceId);
      res.status(200).json(status);
    } catch (error) {
      next(error);
    }
  };

  public addExpense = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(AddQuickExpenseSchema, req.body);
      const status = await this.incomeService.addQuickExpense(userId, workspaceId, input);
      res.status(201).json(status);
    } catch (error) {
      next(error);
    }
  };

  public reconcile = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(ReconcileFreeSpendingSchema, req.body);
      const status = await this.incomeService.reconcileFreeSpendingBalance(
        userId,
        workspaceId,
        input,
      );
      res.status(200).json(status);
    } catch (error) {
      next(error);
    }
  };
}
