import type {
  AuthResponseDTO,
  DeleteAccountInput,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
  UserProfileDTO,
  WorkspaceSummaryDTO,
} from '@ahorroapp/shared';
import type { AppPrismaClient } from '../../../infrastructure/prisma/client';
import type { IJwtProvider } from '../../../infrastructure/security/IJwtProvider';
import type { IPasswordHasher } from '../../../infrastructure/security/IPasswordHasher';
import { NotFoundError, UnauthorizedError, ValidationError } from '../../../shared-kernel/Errors';

const REFRESH_TTL_DAYS = 30;

export class AuthAppService {
  private readonly prisma: AppPrismaClient;
  private readonly passwordHasher: IPasswordHasher;
  private readonly jwtProvider: IJwtProvider;

  constructor(
    prisma: AppPrismaClient,
    passwordHasher: IPasswordHasher,
    jwtProvider: IJwtProvider,
  ) {
    this.prisma = prisma;
    this.passwordHasher = passwordHasher;
    this.jwtProvider = jwtProvider;
  }

  public async register(input: RegisterInput): Promise<AuthResponseDTO> {
    const email = input.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ValidationError('Ya existe una cuenta registrada con ese email', 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const baseCurrency = input.baseCurrency ?? 'ARS';

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          displayName: input.displayName,
          status: 'ACTIVE',
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: 'Personal',
          type: 'PERSONAL',
          baseCurrency,
        },
      });

      await tx.workspaceMembership.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      const plan = await tx.savingsPlan.create({
        data: {
          workspaceId: workspace.id,
          stage: 'ONBOARDING',
          targetEmergencyMonths: 6,
          fixedExpensesReference: '0.00',
          currency: baseCurrency,
        },
      });

      await tx.allocationRule.create({
        data: {
          savingsPlanId: plan.id,
          name: 'Regla 20/15/65 inicial',
          fixedPct: '20.00',
          freeSpendingPct: '15.00',
          savingsPct: '65.00',
          emergencyShareOfSavingsPct: '100.00',
          usdShareOfSavingsPct: '0.00',
          isActive: true,
        },
      });

      return { user, workspace };
    });

    return this.issueSessionTokens(created.user.id, created.user.email, undefined);
  }

  public async login(input: LoginInput): Promise<AuthResponseDTO> {
    const email = input.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedError('Credenciales invalidas', 'INVALID_CREDENTIALS');
    }

    const valid = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Credenciales invalidas', 'INVALID_CREDENTIALS');
    }

    if (this.passwordHasher.needsRehash(user.passwordHash)) {
      const updatedHash = await this.passwordHasher.hash(input.password);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: updatedHash },
      });
    }

    return this.issueSessionTokens(user.id, user.email, input.deviceLabel);
  }

  public async refresh(input: RefreshTokenInput): Promise<AuthResponseDTO> {
    const tokenHash = this.jwtProvider.hashRefreshToken(input.refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt !== null || stored.expiresAt <= new Date()) {
      // Deteccion de reuso: si un token ya revocado vuelve a usarse, revocamos todas las sesiones
      if (stored?.revokedAt !== null && stored?.userId) {
        await this.prisma.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      throw new UnauthorizedError('Refresh token invalido o expirado', 'INVALID_REFRESH_TOKEN');
    }

    if (stored.user.status !== 'ACTIVE') {
      throw new UnauthorizedError('Cuenta no activa', 'ACCOUNT_INACTIVE');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueSessionTokens(stored.user.id, stored.user.email, stored.deviceLabel ?? undefined);
  }

  public async logout(input: RefreshTokenInput): Promise<void> {
    const tokenHash = this.jwtProvider.hashRefreshToken(input.refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  public async getProfile(userId: string): Promise<{
    user: UserProfileDTO;
    workspaces: WorkspaceSummaryDTO[];
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          include: { workspace: true },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        biometricsEnabled: user.biometricsEnabled,
        createdAt: user.createdAt.toISOString(),
      },
      workspaces: user.memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        type: m.workspace.type,
        baseCurrency: m.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
        role: m.role,
      })),
    };
  }

  /**
   * Eliminacion de cuenta in-app obligatoria para App Store y Play Store.
   */
  public async deleteAccount(userId: string, input: DeleteAccountInput): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          include: {
            workspace: {
              include: { memberships: true },
            },
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    const validPassword = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedError('Contrasena incorrecta', 'INVALID_PASSWORD');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.accountDeletionRequest.create({
        data: {
          userId: user.id,
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      // Borramos workspaces donde era el unico miembro (incluye PERSONAL)
      for (const membership of user.memberships) {
        const remainingMembers = membership.workspace.memberships.filter((m) => m.userId !== user.id);
        if (remainingMembers.length === 0) {
          await tx.workspace.delete({ where: { id: membership.workspaceId } });
        } else if (membership.role === 'OWNER') {
          const nextOwner = remainingMembers[0];
          if (nextOwner) {
            await tx.workspaceMembership.update({
              where: { id: nextOwner.id },
              data: { role: 'OWNER' },
            });
          }
        }
      }

      await tx.financialAccount.deleteMany({ where: { ownerUserId: user.id } });
      await tx.user.delete({ where: { id: user.id } });
    });
  }

  public async setBiometricsEnabled(userId: string, enabled: boolean): Promise<UserProfileDTO> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { biometricsEnabled: enabled },
    });
    return {
      id: updated.id,
      email: updated.email,
      displayName: updated.displayName,
      biometricsEnabled: updated.biometricsEnabled,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  private async issueSessionTokens(
    userId: string,
    email: string,
    deviceLabel?: string,
  ): Promise<AuthResponseDTO> {
    const accessToken = this.jwtProvider.signAccessToken({ sub: userId, email });
    const { rawToken, tokenHash } = this.jwtProvider.generateRefreshToken();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        deviceLabel: deviceLabel ?? null,
        expiresAt,
      },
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
