import type { AppPrismaClient } from '../prisma/client';
import type {
  AcceptInvitationOutcome,
  AuthTokenPurposeVal,
  CanonicalFxVal,
  IIdentityRepository,
  InvitationRecord,
  RotateRefreshTokenOutcome,
  SharedGoalRecord,
  UserRecord,
  WorkspaceMembershipRecord,
  WorkspaceRecord,
} from '../../modules/identity/domain/IIdentityRepository';

function toCanonicalFx(raw: unknown): CanonicalFxVal {
  if (raw === 'OFICIAL' || raw === 'MEP' || raw === 'CCL' || raw === 'CRYPTO') {
    return raw;
  }
  return 'MEP';
}

export class PrismaIdentityRepository implements IIdentityRepository {
  private readonly prisma: AppPrismaClient;

  constructor(prisma: AppPrismaClient) {
    this.prisma = prisma;
  }

  public async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  public async findUserById(userId: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id: userId } });
  }

  public async registerUserWithPersonalWorkspace(params: {
    email: string;
    passwordHash: string;
    displayName: string;
    baseCurrency: 'ARS' | 'USD';
    verifyTokenHash: string;
    verifyExpiresAt: Date;
  }): Promise<UserRecord> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: params.email,
          passwordHash: params.passwordHash,
          displayName: params.displayName,
          status: 'ACTIVE',
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: 'Personal',
          type: 'PERSONAL',
          baseCurrency: params.baseCurrency,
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
          currency: params.baseCurrency,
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

      await tx.authActionToken.create({
        data: {
          userId: user.id,
          purpose: 'EMAIL_VERIFY',
          tokenHash: params.verifyTokenHash,
          expiresAt: params.verifyExpiresAt,
        },
      });

      return user;
    });
  }

  public async recordFailedLogin(userId: string, nextAttempts: number, lockedUntil: Date | null): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: nextAttempts,
        lockedUntil,
      },
    });
  }

  public async resetLoginSecurityState(userId: string, newPasswordHash?: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        ...(newPasswordHash ? { passwordHash: newPasswordHash } : {}),
      },
    });
  }

  public async createRefreshToken(params: {
    userId: string;
    tokenHash: string;
    deviceLabel: string | null;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        userId: params.userId,
        tokenHash: params.tokenHash,
        deviceLabel: params.deviceLabel,
        expiresAt: params.expiresAt,
      },
    });
  }

  public async rotateRefreshTokenAtomic(params: {
    tokenHash: string;
    nextTokenHash: string;
    nextExpiresAt: Date;
    now: Date;
  }): Promise<RotateRefreshTokenOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const stored = await tx.refreshToken.findUnique({
        where: { tokenHash: params.tokenHash },
        include: { user: true },
      });

      if (!stored) {
        return { status: 'NOT_FOUND' };
      }

      if (stored.revokedAt !== null) {
        if (stored.revokedReason !== 'LOGOUT') {
          await tx.refreshToken.updateMany({
            where: { familyId: stored.familyId, revokedAt: null },
            data: { revokedAt: params.now, revokedReason: 'REUSE_DETECTED' },
          });
        }
        return { status: 'REVOKED' };
      }

      if (stored.expiresAt <= params.now) {
        return { status: 'EXPIRED' };
      }

      if (stored.user.status !== 'ACTIVE') {
        return { status: 'INACTIVE' };
      }

      const claimed = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: params.now, revokedReason: 'ROTATED' },
      });

      if (claimed.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: params.now, revokedReason: 'REUSE_DETECTED' },
        });
        return { status: 'REVOKED' };
      }

      await tx.refreshToken.create({
        data: {
          userId: stored.user.id,
          familyId: stored.familyId,
          tokenHash: params.nextTokenHash,
          deviceLabel: stored.deviceLabel ?? null,
          expiresAt: params.nextExpiresAt,
        },
      });

      return {
        status: 'OK',
        userId: stored.user.id,
        email: stored.user.email,
        deviceLabel: stored.deviceLabel ?? null,
      };
    });
  }

  public async revokeRefreshTokenByHash(tokenHash: string, reason: string, now: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now, revokedReason: reason },
    });
  }

  public async createActionToken(params: {
    userId: string;
    purpose: AuthTokenPurposeVal;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.authActionToken.create({
      data: {
        userId: params.userId,
        purpose: params.purpose,
        tokenHash: params.tokenHash,
        expiresAt: params.expiresAt,
      },
    });
  }

  public async consumeEmailVerificationToken(tokenHash: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const actionToken = await tx.authActionToken.findUnique({ where: { tokenHash } });
      if (
        !actionToken ||
        actionToken.purpose !== 'EMAIL_VERIFY' ||
        actionToken.consumedAt !== null ||
        actionToken.expiresAt <= now
      ) {
        return false;
      }

      const consumed = await tx.authActionToken.updateMany({
        where: { id: actionToken.id, consumedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        return false;
      }

      await tx.user.update({
        where: { id: actionToken.userId },
        data: { emailVerifiedAt: now },
      });
      return true;
    });
  }

  public async consumePasswordResetToken(
    tokenHash: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const actionToken = await tx.authActionToken.findUnique({ where: { tokenHash } });
      if (
        !actionToken ||
        actionToken.purpose !== 'PASSWORD_RESET' ||
        actionToken.consumedAt !== null ||
        actionToken.expiresAt <= now
      ) {
        return false;
      }

      const consumed = await tx.authActionToken.updateMany({
        where: { id: actionToken.id, consumedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        return false;
      }

      await tx.user.update({
        where: { id: actionToken.userId },
        data: {
          passwordHash: newPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: actionToken.userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'PASSWORD_RESET' },
      });
      return true;
    });
  }

  public async updatePasswordAndRevokeSessions(
    userId: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'PASSWORD_CHANGED' },
      });
    });
  }

  public async updateBiometricsEnabled(userId: string, enabled: boolean): Promise<UserRecord> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { biometricsEnabled: enabled },
    });
  }

  public async deleteAccountSafely(
    userId: string,
    anonymizedEmailHash: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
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
        return false;
      }

      await tx.accountDeletionRequest.create({
        data: {
          userId: user.id,
          anonymizedEmailHash,
          status: 'COMPLETED',
          completedAt: now,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'ACCOUNT_DELETED' },
      });

      for (const membership of user.memberships) {
        const remainingMembers = membership.workspace.memberships.filter((m) => m.userId !== user.id);
        if (remainingMembers.length === 0) {
          await tx.workspace.delete({ where: { id: membership.workspaceId } });
          continue;
        }

        const nextOwner = remainingMembers.find((m) => m.role === 'OWNER') ?? remainingMembers[0];
        if (nextOwner) {
          if (membership.role === 'OWNER' && nextOwner.role !== 'OWNER') {
            await tx.workspaceMembership.update({
              where: { id: nextOwner.id },
              data: { role: 'OWNER' },
            });
          }

          await tx.financialAccount.updateMany({
            where: {
              workspaceId: membership.workspaceId,
              ownerUserId: user.id,
              visibility: 'WORKSPACE_SHARED',
            },
            data: { ownerUserId: nextOwner.userId },
          });
        }

        await tx.financialAccount.deleteMany({
          where: {
            workspaceId: membership.workspaceId,
            ownerUserId: user.id,
            visibility: 'PRIVATE_TO_OWNER',
          },
        });
      }

      await tx.financialAccount.deleteMany({
        where: { ownerUserId: user.id, visibility: 'PRIVATE_TO_OWNER' },
      });

      await tx.user.delete({ where: { id: user.id } });
      return true;
    });
  }

  public async listUserMemberships(userId: string): Promise<WorkspaceMembershipRecord[]> {
    const rows = await this.prisma.workspaceMembership.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { joinedAt: 'asc' },
    });

    return rows.map((m) => ({
      id: m.id,
      workspaceId: m.workspaceId,
      userId: m.userId,
      role: m.role,
      workspace: {
        id: m.workspace.id,
        name: m.workspace.name,
        type: m.workspace.type,
        baseCurrency: m.workspace.baseCurrency,
        canonicalFxRateType: toCanonicalFx(m.workspace.canonicalFxRateType),
      },
    }));
  }

  public async findWorkspaceMembership(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceMembershipRecord | null> {
    const m = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: { workspace: true },
    });
    if (!m) return null;

    return {
      id: m.id,
      workspaceId: m.workspaceId,
      userId: m.userId,
      role: m.role,
      workspace: {
        id: m.workspace.id,
        name: m.workspace.name,
        type: m.workspace.type,
        baseCurrency: m.workspace.baseCurrency,
        canonicalFxRateType: toCanonicalFx(m.workspace.canonicalFxRateType),
      },
    };
  }

  public async workspaceExists(workspaceId: string): Promise<boolean> {
    const found = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true },
    });
    return Boolean(found);
  }

  public async createSharedWorkspace(params: {
    userId: string;
    name: string;
    baseCurrency: 'ARS' | 'USD';
  }): Promise<WorkspaceRecord> {
    const ws = await this.prisma.$transaction(async (tx) => {
      const created = await tx.workspace.create({
        data: {
          name: params.name,
          type: 'SHARED',
          baseCurrency: params.baseCurrency,
        },
      });

      await tx.workspaceMembership.create({
        data: {
          workspaceId: created.id,
          userId: params.userId,
          role: 'OWNER',
        },
      });

      const plan = await tx.savingsPlan.create({
        data: {
          workspaceId: created.id,
          stage: 'ONBOARDING',
          targetEmergencyMonths: 3,
          fixedExpensesReference: '0.00',
          currency: params.baseCurrency,
        },
      });

      await tx.allocationRule.create({
        data: {
          savingsPlanId: plan.id,
          name: 'Regla compartida base',
          fixedPct: '20.00',
          freeSpendingPct: '15.00',
          savingsPct: '65.00',
          emergencyShareOfSavingsPct: '100.00',
          usdShareOfSavingsPct: '0.00',
          isActive: true,
        },
      });

      return created;
    });

    return {
      id: ws.id,
      name: ws.name,
      type: ws.type,
      baseCurrency: ws.baseCurrency,
      canonicalFxRateType: toCanonicalFx(ws.canonicalFxRateType),
    };
  }

  public async updateWorkspaceSettings(
    workspaceId: string,
    patch: { name?: string; baseCurrency?: 'ARS' | 'USD'; canonicalFxRateType?: CanonicalFxVal },
  ): Promise<WorkspaceRecord> {
    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.baseCurrency !== undefined ? { baseCurrency: patch.baseCurrency } : {}),
        ...(patch.canonicalFxRateType !== undefined ? { canonicalFxRateType: patch.canonicalFxRateType } : {}),
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      type: updated.type,
      baseCurrency: updated.baseCurrency,
      canonicalFxRateType: toCanonicalFx(updated.canonicalFxRateType),
    };
  }

  public async createInvitation(params: {
    workspaceId: string;
    invitedEmail: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<InvitationRecord> {
    return this.prisma.workspaceInvitation.create({
      data: {
        workspaceId: params.workspaceId,
        invitedEmail: params.invitedEmail,
        tokenHash: params.tokenHash,
        status: 'PENDING',
        expiresAt: params.expiresAt,
      },
    });
  }

  public async listInvitations(workspaceId: string): Promise<InvitationRecord[]> {
    return this.prisma.workspaceInvitation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  public async revokeInvitation(workspaceId: string, invitationId: string): Promise<boolean> {
    const updated = await this.prisma.workspaceInvitation.updateMany({
      where: { id: invitationId, workspaceId, status: 'PENDING' },
      data: { status: 'REVOKED' },
    });
    return updated.count === 1;
  }

  public async acceptInvitationAtomic(params: {
    userId: string;
    userEmail: string;
    tokenHash: string;
    now: Date;
  }): Promise<AcceptInvitationOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const invitation = await tx.workspaceInvitation.findUnique({
        where: { tokenHash: params.tokenHash },
        include: { workspace: true },
      });

      if (!invitation || invitation.status !== 'PENDING') {
        return { status: 'NOT_FOUND' };
      }

      if (invitation.expiresAt <= params.now) {
        await tx.workspaceInvitation.updateMany({
          where: { id: invitation.id, status: 'PENDING' },
          data: { status: 'EXPIRED' },
        });
        return { status: 'EXPIRED' };
      }

      if (invitation.invitedEmail.toLowerCase() !== params.userEmail.toLowerCase()) {
        return { status: 'EMAIL_MISMATCH' };
      }

      const claimed = await tx.workspaceInvitation.updateMany({
        where: { id: invitation.id, status: 'PENDING' },
        data: { status: 'ACCEPTED' },
      });
      if (claimed.count !== 1) {
        return { status: 'NOT_FOUND' };
      }

      await tx.workspaceMembership.upsert({
        where: { workspaceId_userId: { workspaceId: invitation.workspaceId, userId: params.userId } },
        update: {},
        create: {
          workspaceId: invitation.workspaceId,
          userId: params.userId,
          role: 'MEMBER',
        },
      });

      return {
        status: 'OK',
        workspace: {
          id: invitation.workspace.id,
          name: invitation.workspace.name,
          type: invitation.workspace.type,
          baseCurrency: invitation.workspace.baseCurrency,
          canonicalFxRateType: toCanonicalFx(invitation.workspace.canonicalFxRateType),
        },
      };
    });
  }

  public async listSharedGoals(workspaceId: string): Promise<SharedGoalRecord[]> {
    const goals = await this.prisma.sharedGoal.findMany({
      where: { workspaceId },
      include: {
        contributions: {
          include: { user: true },
          orderBy: { contributedAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return goals.map((g) => this.mapGoalRecord(g));
  }

  public async createSharedGoal(params: {
    workspaceId: string;
    title: string;
    targetAmount: string;
    currency: 'ARS' | 'USD';
    targetDate: Date | null;
  }): Promise<SharedGoalRecord> {
    const goal = await this.prisma.sharedGoal.create({
      data: {
        workspaceId: params.workspaceId,
        title: params.title,
        targetAmount: params.targetAmount,
        currency: params.currency,
        targetDate: params.targetDate,
      },
      include: {
        contributions: { include: { user: true } },
      },
    });

    return this.mapGoalRecord(goal);
  }

  public async addGoalContribution(params: {
    workspaceId: string;
    goalId: string;
    userId: string;
    amount: string;
    note: string | null;
  }): Promise<SharedGoalRecord | null> {
    const goal = await this.prisma.sharedGoal.findFirst({
      where: { id: params.goalId, workspaceId: params.workspaceId },
      select: { id: true },
    });
    if (!goal) {
      return null;
    }

    await this.prisma.goalContribution.create({
      data: {
        sharedGoalId: params.goalId,
        userId: params.userId,
        amount: params.amount,
        note: params.note,
      },
    });

    const updated = await this.prisma.sharedGoal.findUniqueOrThrow({
      where: { id: params.goalId },
      include: {
        contributions: {
          include: { user: true },
          orderBy: { contributedAt: 'desc' },
        },
      },
    });

    return this.mapGoalRecord(updated);
  }

  private mapGoalRecord(goal: {
    id: string;
    workspaceId: string;
    title: string;
    targetAmount: { toFixed: (d?: number) => string };
    currency: string;
    targetDate: Date | null;
    contributions: Array<{
      id: string;
      userId: string | null;
      amount: { toFixed: (d?: number) => string };
      note: string | null;
      contributedAt: Date;
      user: { displayName: string } | null;
    }>;
  }): SharedGoalRecord {
    return {
      id: goal.id,
      workspaceId: goal.workspaceId,
      title: goal.title,
      targetAmount: goal.targetAmount.toFixed(2),
      currency: goal.currency,
      targetDate: goal.targetDate,
      contributions: goal.contributions.map((c) => ({
        id: c.id,
        userId: c.userId,
        userName: c.user?.displayName ?? 'Usuario eliminado',
        amount: c.amount.toFixed(2),
        note: c.note,
        contributedAt: c.contributedAt,
      })),
    };
  }
}
