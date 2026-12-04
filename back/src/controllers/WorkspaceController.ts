import type { NextFunction, Response } from 'express';
import {
  AcceptInvitationSchema,
  AddGoalContributionSchema,
  CreateInvitationSchema,
  CreateSharedGoalSchema,
  CreateSharedWorkspaceSchema,
} from '@ahorroapp/shared';
import type { WorkspaceAppService } from '@ahorroapp/core';
import {
  requireParam,
  requireUserId,
  type AuthenticatedRequest,
} from '../middlewares/authMiddleware';
import { parseBody } from './validation';

export class WorkspaceController {
  private readonly workspaceService: WorkspaceAppService;

  constructor(workspaceService: WorkspaceAppService) {
    this.workspaceService = workspaceService;
  }

  public listWorkspaces = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaces = await this.workspaceService.listWorkspaces(userId);
      res.status(200).json({ workspaces });
    } catch (error) {
      next(error);
    }
  };

  public createSharedWorkspace = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const input = parseBody(CreateSharedWorkspaceSchema, req.body);
      const workspace = await this.workspaceService.createSharedWorkspace(userId, input);
      res.status(201).json({ workspace });
    } catch (error) {
      next(error);
    }
  };

  public createInvitation = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(CreateInvitationSchema, req.body);
      const invitation = await this.workspaceService.createInvitation(userId, workspaceId, input);
      res.status(201).json({ invitation });
    } catch (error) {
      next(error);
    }
  };

  public acceptInvitation = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const input = parseBody(AcceptInvitationSchema, req.body);
      const workspace = await this.workspaceService.acceptInvitation(userId, input);
      res.status(200).json({ workspace });
    } catch (error) {
      next(error);
    }
  };

  public listGoals = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const goals = await this.workspaceService.listSharedGoals(userId, workspaceId);
      res.status(200).json({ goals });
    } catch (error) {
      next(error);
    }
  };

  public createGoal = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const input = parseBody(CreateSharedGoalSchema, req.body);
      const goal = await this.workspaceService.createSharedGoal(userId, workspaceId, input);
      res.status(201).json({ goal });
    } catch (error) {
      next(error);
    }
  };

  public addContribution = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const workspaceId = requireParam(req, 'workspaceId');
      const goalId = requireParam(req, 'goalId');
      const input = parseBody(AddGoalContributionSchema, req.body);
      const goal = await this.workspaceService.addGoalContribution(userId, workspaceId, goalId, input);
      res.status(201).json({ goal });
    } catch (error) {
      next(error);
    }
  };
}
