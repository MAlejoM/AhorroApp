import type { NextFunction, Request, Response } from 'express';
import {
  DeleteAccountSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  UpdateBiometricsSchema,
} from '@ahorroapp/shared';
import type { AuthAppService } from '@ahorroapp/core';
import { requireUserId, type AuthenticatedRequest } from '../middlewares/authMiddleware';
import { parseBody } from './validation';

export class AuthController {
  private readonly authService: AuthAppService;

  constructor(authService: AuthAppService) {
    this.authService = authService;
  }

  public register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(RegisterSchema, req.body);
      const result = await this.authService.register(input);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  public login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(LoginSchema, req.body);
      const result = await this.authService.login(input);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  public refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(RefreshTokenSchema, req.body);
      const result = await this.authService.refresh(input);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  public logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(RefreshTokenSchema, req.body);
      await this.authService.logout(input);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  public me = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const profile = await this.authService.getProfile(userId);
      res.status(200).json(profile);
    } catch (error) {
      next(error);
    }
  };

  public deleteAccount = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const input = parseBody(DeleteAccountSchema, req.body);
      await this.authService.deleteAccount(userId, input);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  public updateBiometrics = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const input = parseBody(UpdateBiometricsSchema, req.body);
      const user = await this.authService.setBiometricsEnabled(userId, input.enabled);
      res.status(200).json({ user });
    } catch (error) {
      next(error);
    }
  };
}
