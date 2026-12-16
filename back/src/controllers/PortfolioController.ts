import type { NextFunction, Request, Response } from 'express';
import {
  CreateAccountSchema,
  ReconcileAccountSchema,
  RecordAccountMovementSchema,
  TransferBetweenAccountsSchema,
  UpdateAccountSchema,
} from '@ahorroapp/shared';
import type { PortfolioFxAppService } from '@ahorroapp/core';
import {
  requireParam,
  requireUserId,
  type AuthenticatedRequest,
} from '../middlewares/authMiddleware';
import { parseBody } from './validation';

export class PortfolioController {
  private readonly portfolioService: PortfolioFxAppService;

  constructor(portfolioService: PortfolioFxAppService) {
    this.portfolioService = portfolioService;
  }

  public listAccounts = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const accounts = await this.portfolioService.listAccounts(userId, workspaceId);
      res.status(200).json({ accounts });
    } catch (error) {
      next(error);
    }
  };

  public createAccount = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(CreateAccountSchema, req.body);
      const account = await this.portfolioService.createAccount(userId, workspaceId, input);
      res.status(201).json({ account });
    } catch (error) {
      next(error);
    }
  };

  public updateAccount = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const accountId = requireParam(req, 'accountId');
      const input = parseBody(UpdateAccountSchema, req.body);
      const account = await this.portfolioService.updateAccount(userId, workspaceId, accountId, input);
      res.status(200).json({ account });
    } catch (error) {
      next(error);
    }
  };

  public archiveAccount = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const accountId = requireParam(req, 'accountId');
      await this.portfolioService.archiveAccount(userId, workspaceId, accountId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  public reconcileAccount = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const accountId = requireParam(req, 'accountId');
      const input = parseBody(ReconcileAccountSchema, req.body);
      const account = await this.portfolioService.reconcileAccountBalance(
        userId,
        workspaceId,
        accountId,
        input,
      );
      res.status(200).json({ account });
    } catch (error) {
      next(error);
    }
  };

  public listAccountMovements = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const accountId = requireParam(req, 'accountId');
      const movements = await this.portfolioService.listAccountMovements(userId, workspaceId, accountId);
      res.status(200).json({ movements });
    } catch (error) {
      next(error);
    }
  };

  public recordAccountMovement = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const accountId = requireParam(req, 'accountId');
      const input = parseBody(RecordAccountMovementSchema, req.body);
      const account = await this.portfolioService.recordAccountMovement(
        userId,
        workspaceId,
        accountId,
        input,
      );
      res.status(200).json({ account });
    } catch (error) {
      next(error);
    }
  };

  public transferAccounts = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(TransferBetweenAccountsSchema, req.body);
      const result = await this.portfolioService.transferBetweenAccounts(userId, workspaceId, input);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  public getLatestFx = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const rates = await this.portfolioService.getFxRates(forceRefresh);
      res.status(200).json({ rates });
    } catch (error) {
      next(error);
    }
  };

  public getCopilotSummary = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const summary = await this.portfolioService.getCopilotSummary(userId, workspaceId);
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  };
}
