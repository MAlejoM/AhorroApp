import type { NextFunction, Response } from 'express';
import {
  ConfigureSavingsPlanSchema,
  ConfirmSavingsStageSchema,
  RecordIncomeSchema,
  UpsertIncomeSourceSchema,
} from '@ahorroapp/shared';
import type { IncomeAllocationAppService } from '@ahorroapp/core';
import {
  requireParam,
  requireUserId,
  type AuthenticatedRequest,
} from '../middlewares/authMiddleware';
import { parseBody } from './validation';

export class IncomeController {
  private readonly incomeService: IncomeAllocationAppService;

  constructor(incomeService: IncomeAllocationAppService) {
    this.incomeService = incomeService;
  }

  public getSavingsPlan = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const plan = await this.incomeService.getSavingsPlan(userId, workspaceId);
      res.status(200).json({ plan });
    } catch (error) {
      next(error);
    }
  };

  public configureSavingsPlan = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(ConfigureSavingsPlanSchema, req.body);
      const plan = await this.incomeService.configureSavingsPlan(userId, workspaceId, input);
      res.status(200).json({ plan });
    } catch (error) {
      next(error);
    }
  };

  public confirmSavingsStage = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(ConfirmSavingsStageSchema, req.body);
      const plan = await this.incomeService.confirmSavingsPlanStage(userId, workspaceId, input);
      res.status(200).json({ plan });
    } catch (error) {
      next(error);
    }
  };

  public listIncomeSources = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const sources = await this.incomeService.listIncomeSources(userId, workspaceId);
      res.status(200).json({ sources });
    } catch (error) {
      next(error);
    }
  };

  public upsertIncomeSource = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(UpsertIncomeSourceSchema, req.body);
      const source = await this.incomeService.upsertIncomeSource(userId, workspaceId, input);
      res.status(201).json({ source });
    } catch (error) {
      next(error);
    }
  };

  public listIncomes = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const incomes = await this.incomeService.listIncomeEvents(userId, workspaceId);
      res.status(200).json({ incomes });
    } catch (error) {
      next(error);
    }
  };

  public recordIncome = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(RecordIncomeSchema, req.body);
      const income = await this.incomeService.recordAndAllocateIncome(userId, workspaceId, input);
      res.status(201).json({ income });
    } catch (error) {
      next(error);
    }
  };
}
