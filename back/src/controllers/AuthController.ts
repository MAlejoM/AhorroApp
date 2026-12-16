import type { NextFunction, Request, Response } from 'express';
import {
  ChangePasswordSchema,
  DeleteAccountSchema,
  ForgotPasswordSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  UpdateBiometricsSchema,
  VerifyEmailSchema,
} from '@ahorroapp/shared';
import { UnauthorizedError, type AuthAppService } from '@ahorroapp/core';
import {
  assertValidCookieOrigin,
  clearRefreshCookie,
  readSignedRefreshCookie,
  setRefreshCookie,
} from '../http/cookies';
import { requireUserId, type AuthenticatedRequest } from '../middlewares/authMiddleware';
import { parseBody } from './validation';

export interface AuthControllerOptions {
  cookieSecret: string;
  isProduction: boolean;
  corsOrigins: string[];
  refreshTtlDays: number;
}

export class AuthController {
  private readonly authService: AuthAppService;
  private readonly cookieSecret: string;
  private readonly isProduction: boolean;
  private readonly corsOrigins: string[];
  private readonly refreshMaxAgeMs: number;

  constructor(authService: AuthAppService, options: AuthControllerOptions) {
    this.authService = authService;
    this.cookieSecret = options.cookieSecret;
    this.isProduction = options.isProduction;
    this.corsOrigins = options.corsOrigins;
    this.refreshMaxAgeMs = options.refreshTtlDays * 24 * 60 * 60 * 1000;
  }

  private isWebClient(req: Request): boolean {
    return req.header('x-client-platform')?.toLowerCase() === 'web';
  }

  private respondWithSession(req: Request, res: Response, status: number, result: Awaited<ReturnType<AuthAppService['login']>>): void {
    setRefreshCookie(res, result.refreshToken, {
      secret: this.cookieSecret,
      isProduction: this.isProduction,
      maxAgeMs: this.refreshMaxAgeMs,
    });

    const isWeb = this.isWebClient(req);
    res.status(status).json(
      isWeb
        ? {
            ...result,
            refreshToken: '',
          }
        : result,
    );
  }

  public register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(RegisterSchema, req.body);
      const result = await this.authService.register(input);
      this.respondWithSession(req, res, 201, result);
    } catch (error) {
      next(error);
    }
  };

  public login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(LoginSchema, req.body);
      const result = await this.authService.login(input);
      this.respondWithSession(req, res, 200, result);
    } catch (error) {
      next(error);
    }
  };

  public refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(RefreshTokenSchema, req.body ?? {});
      let refreshToken = input.refreshToken;
      let usedCookie = false;

      if (!refreshToken) {
        assertValidCookieOrigin(req, this.corsOrigins);
        refreshToken = readSignedRefreshCookie(req, this.cookieSecret) ?? undefined;
        usedCookie = true;
      }

      try {
        const result = await this.authService.refresh({ refreshToken });
        this.respondWithSession(req, res, 200, result);
      } catch (err) {
        if (usedCookie || err instanceof UnauthorizedError) {
          clearRefreshCookie(res, this.isProduction);
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  };

  public logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(RefreshTokenSchema, req.body ?? {});
      let refreshToken = input.refreshToken;

      if (!refreshToken) {
        const cookieToken = readSignedRefreshCookie(req, this.cookieSecret);
        if (cookieToken) {
          assertValidCookieOrigin(req, this.corsOrigins);
          refreshToken = cookieToken;
        }
      }

      await this.authService.logout({ refreshToken });
      clearRefreshCookie(res, this.isProduction);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  public verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(VerifyEmailSchema, req.body);
      await this.authService.verifyEmail(input);
      res.status(200).json({ verified: true });
    } catch (error) {
      next(error);
    }
  };

  public resendVerification = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      await this.authService.resendVerificationEmail(userId);
      res.status(200).json({ sent: true });
    } catch (error) {
      next(error);
    }
  };

  public forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(ForgotPasswordSchema, req.body);
      await this.authService.forgotPassword(input);
      res.status(200).json({ sent: true });
    } catch (error) {
      next(error);
    }
  };

  public resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(ResetPasswordSchema, req.body);
      await this.authService.resetPassword(input);
      clearRefreshCookie(res, this.isProduction);
      res.status(200).json({ reset: true });
    } catch (error) {
      next(error);
    }
  };

  public changePassword = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const input = parseBody(ChangePasswordSchema, req.body);
      await this.authService.changePassword(userId, input);
      clearRefreshCookie(res, this.isProduction);
      res.status(200).json({ changed: true });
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
      clearRefreshCookie(res, this.isProduction);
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
