import crypto from 'node:crypto';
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
  type AuthResponseDTO,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type ForgotPasswordInput,
  type LoginInput,
  type RefreshTokenInput,
  type RegisterInput,
  type ResetPasswordInput,
  type UserProfileDTO,
  type VerifyEmailInput,
  type WorkspaceSummaryDTO,
} from '@ahorroapp/shared';
import type { IEmailSender } from '../../../infrastructure/email/IEmailSender';
import { NoopEmailSender } from '../../../infrastructure/email/NoopEmailSender';
import type { IJwtProvider } from '../../../infrastructure/security/IJwtProvider';
import type { IPasswordHasher } from '../../../infrastructure/security/IPasswordHasher';
import { NotFoundError, UnauthorizedError, ValidationError } from '../../../shared-kernel/Errors';
import { validateInput } from '../../../shared-kernel/validateInput';
import type { IIdentityRepository } from '../domain/IIdentityRepository';

const DEFAULT_REFRESH_TTL_DAYS = 30;
const EMAIL_VERIFY_TTL_HOURS = 24;
const PASSWORD_RESET_TTL_MINUTES = 30;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MINUTES = 15;

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export class AuthAppService {
  private readonly identityRepo: IIdentityRepository;
  private readonly passwordHasher: IPasswordHasher;
  private readonly jwtProvider: IJwtProvider;
  private readonly emailSender: IEmailSender;
  private readonly refreshTtlDays: number;
  private dummyHashPromise: Promise<string> | null = null;

  constructor(
    identityRepo: IIdentityRepository,
    passwordHasher: IPasswordHasher,
    jwtProvider: IJwtProvider,
    emailSender: IEmailSender = new NoopEmailSender(),
    refreshTtlDays = DEFAULT_REFRESH_TTL_DAYS,
  ) {
    this.identityRepo = identityRepo;
    this.passwordHasher = passwordHasher;
    this.jwtProvider = jwtProvider;
    this.emailSender = emailSender;
    this.refreshTtlDays = refreshTtlDays;
  }

  public async register(rawInput: RegisterInput): Promise<AuthResponseDTO> {
    const input = validateInput(RegisterSchema, rawInput);
    const email = input.email.trim().toLowerCase();
    const existing = await this.identityRepo.findUserByEmail(email);
    if (existing) {
      throw new ValidationError('Ya existe una cuenta registrada con ese email', 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const baseCurrency = input.baseCurrency ?? 'ARS';
    const rawVerifyToken = crypto.randomBytes(16).toString('hex');
    const verifyTokenHash = sha256Hex(rawVerifyToken);
    const verifyExpiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_HOURS * 3600 * 1000);

    const user = await this.identityRepo.registerUserWithPersonalWorkspace({
      email,
      passwordHash,
      displayName: input.displayName,
      baseCurrency,
      verifyTokenHash,
      verifyExpiresAt,
    });

    await this.emailSender.sendEmailVerification({
      to: user.email,
      displayName: user.displayName,
      verificationToken: rawVerifyToken,
    });

    return this.issueSessionTokens(user.id, user.email, undefined);
  }

  public async login(rawInput: LoginInput): Promise<AuthResponseDTO> {
    const input = validateInput(LoginSchema, rawInput);
    const email = input.email.trim().toLowerCase();
    const user = await this.identityRepo.findUserByEmail(email);

    if (!user || user.status !== 'ACTIVE') {
      await this.verifyAgainstDummyHash(input.password);
      throw new UnauthorizedError('Credenciales invalidas', 'INVALID_CREDENTIALS');
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      throw new UnauthorizedError(
        'Cuenta bloqueada temporalmente por intentos fallidos',
        'ACCOUNT_LOCKED',
      );
    }

    const valid = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      await this.identityRepo.recordFailedLogin(
        user.id,
        nextAttempts,
        shouldLock ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000) : null,
      );
      throw new UnauthorizedError('Credenciales invalidas', 'INVALID_CREDENTIALS');
    }

    if (
      user.failedLoginAttempts > 0 ||
      user.lockedUntil !== null ||
      this.passwordHasher.needsRehash(user.passwordHash)
    ) {
      const updatedHash = this.passwordHasher.needsRehash(user.passwordHash)
        ? await this.passwordHasher.hash(input.password)
        : undefined;
      await this.identityRepo.resetLoginSecurityState(user.id, updatedHash);
    }

    return this.issueSessionTokens(user.id, user.email, input.deviceLabel);
  }

  public async refresh(rawInput: RefreshTokenInput): Promise<AuthResponseDTO> {
    const input = validateInput(RefreshTokenSchema, rawInput);
    if (!input.refreshToken) {
      throw new UnauthorizedError('Refresh token requerido', 'INVALID_REFRESH_TOKEN');
    }

    const tokenHash = this.jwtProvider.hashRefreshToken(input.refreshToken);
    const now = new Date();
    const { rawToken, tokenHash: nextTokenHash } = this.jwtProvider.generateRefreshToken();
    const nextExpiresAt = new Date(now.getTime() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    const outcome = await this.identityRepo.rotateRefreshTokenAtomic({
      tokenHash,
      nextTokenHash,
      nextExpiresAt,
      now,
    });

    if (outcome.status === 'INACTIVE') {
      throw new UnauthorizedError('Cuenta no activa', 'ACCOUNT_INACTIVE');
    }
    if (outcome.status !== 'OK') {
      throw new UnauthorizedError('Refresh token invalido o expirado', 'INVALID_REFRESH_TOKEN');
    }

    const accessToken = this.jwtProvider.signAccessToken({
      sub: outcome.userId,
      email: outcome.email,
    });
    const profile = await this.getProfile(outcome.userId);
    return {
      accessToken,
      refreshToken: rawToken,
      user: profile.user,
      workspaces: profile.workspaces,
    };
  }

  public async logout(rawInput: RefreshTokenInput): Promise<void> {
    const input = validateInput(RefreshTokenSchema, rawInput);
    if (!input.refreshToken) {
      return;
    }
    const tokenHash = this.jwtProvider.hashRefreshToken(input.refreshToken);
    await this.identityRepo.revokeRefreshTokenByHash(tokenHash, 'LOGOUT', new Date());
  }

  public async verifyEmail(rawInput: VerifyEmailInput): Promise<void> {
    const input = validateInput(VerifyEmailSchema, rawInput);
    const ok = await this.identityRepo.consumeEmailVerificationToken(
      sha256Hex(input.token.trim()),
      new Date(),
    );
    if (!ok) {
      throw new ValidationError(
        'Token de verificacion invalido o expirado',
        'INVALID_VERIFICATION_TOKEN',
      );
    }
  }

  public async resendVerificationEmail(userId: string): Promise<void> {
    const user = await this.identityRepo.findUserById(userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }
    if (user.emailVerifiedAt) {
      return;
    }

    const rawToken = crypto.randomBytes(16).toString('hex');
    await this.identityRepo.createActionToken({
      userId: user.id,
      purpose: 'EMAIL_VERIFY',
      tokenHash: sha256Hex(rawToken),
      expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_HOURS * 3600 * 1000),
    });

    await this.emailSender.sendEmailVerification({
      to: user.email,
      displayName: user.displayName,
      verificationToken: rawToken,
    });
  }

  public async forgotPassword(rawInput: ForgotPasswordInput): Promise<void> {
    const input = validateInput(ForgotPasswordSchema, rawInput);
    const email = input.email.trim().toLowerCase();
    const user = await this.identityRepo.findUserByEmail(email);
    if (!user || user.status !== 'ACTIVE') {
      return;
    }

    const rawToken = crypto.randomBytes(16).toString('hex');
    await this.identityRepo.createActionToken({
      userId: user.id,
      purpose: 'PASSWORD_RESET',
      tokenHash: sha256Hex(rawToken),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000),
    });

    await this.emailSender.sendPasswordReset({
      to: user.email,
      displayName: user.displayName,
      resetToken: rawToken,
    });
  }

  public async resetPassword(rawInput: ResetPasswordInput): Promise<void> {
    const input = validateInput(ResetPasswordSchema, rawInput);
    const newHash = await this.passwordHasher.hash(input.newPassword);
    const ok = await this.identityRepo.consumePasswordResetToken(
      sha256Hex(input.token.trim()),
      newHash,
      new Date(),
    );
    if (!ok) {
      throw new ValidationError('Token de recuperacion invalido o expirado', 'INVALID_RESET_TOKEN');
    }
  }

  public async changePassword(userId: string, rawInput: ChangePasswordInput): Promise<void> {
    const input = validateInput(ChangePasswordSchema, rawInput);
    const user = await this.identityRepo.findUserById(userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    const valid = await this.passwordHasher.verify(input.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Contrasena actual incorrecta', 'INVALID_PASSWORD');
    }

    const newHash = await this.passwordHasher.hash(input.newPassword);
    await this.identityRepo.updatePasswordAndRevokeSessions(user.id, newHash, new Date());
  }

  public async getProfile(userId: string): Promise<{
    user: UserProfileDTO;
    workspaces: WorkspaceSummaryDTO[];
  }> {
    const [user, memberships] = await Promise.all([
      this.identityRepo.findUserById(userId),
      this.identityRepo.listUserMemberships(userId),
    ]);

    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        biometricsEnabled: user.biometricsEnabled,
        emailVerified: user.emailVerifiedAt !== null,
        createdAt: user.createdAt.toISOString(),
      },
      workspaces: memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        type: m.workspace.type,
        baseCurrency: m.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
        role: m.role,
        canonicalFxRateType: m.workspace.canonicalFxRateType,
      })),
    };
  }

  public async deleteAccount(userId: string, rawInput: DeleteAccountInput): Promise<void> {
    const input = validateInput(DeleteAccountSchema, rawInput);
    const precheck = await this.identityRepo.findUserById(userId);
    if (!precheck || precheck.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    const validPassword = await this.passwordHasher.verify(input.password, precheck.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedError('Contrasena incorrecta', 'INVALID_PASSWORD');
    }

    const deleted = await this.identityRepo.deleteAccountSafely(
      userId,
      sha256Hex(precheck.email.toLowerCase()),
      new Date(),
    );
    if (!deleted) {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }
  }

  public async setBiometricsEnabled(userId: string, enabled: boolean): Promise<UserProfileDTO> {
    validateInput(UpdateBiometricsSchema, { enabled });
    const existing = await this.identityRepo.findUserById(userId);
    if (!existing || existing.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    const updated = await this.identityRepo.updateBiometricsEnabled(userId, enabled);
    return {
      id: updated.id,
      email: updated.email,
      displayName: updated.displayName,
      biometricsEnabled: updated.biometricsEnabled,
      emailVerified: updated.emailVerifiedAt !== null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  private async verifyAgainstDummyHash(password: string): Promise<void> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.passwordHasher.hash('ahorroapp-dummy-timing-guard');
    }
    const dummyHash = await this.dummyHashPromise;
    await this.passwordHasher.verify(password, dummyHash);
  }

  private async issueSessionTokens(
    userId: string,
    email: string,
    deviceLabel?: string,
  ): Promise<AuthResponseDTO> {
    const accessToken = this.jwtProvider.signAccessToken({ sub: userId, email });
    const { rawToken, tokenHash } = this.jwtProvider.generateRefreshToken();
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.identityRepo.createRefreshToken({
      userId,
      tokenHash,
      deviceLabel: deviceLabel ?? null,
      expiresAt,
    });

    const profile = await this.getProfile(userId);
    return {
      accessToken,
      refreshToken: rawToken,
      user: profile.user,
      workspaces: profile.workspaces,
    };
  }
}
