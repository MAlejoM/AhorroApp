import crypto from 'node:crypto';
import Decimal from 'decimal.js';
import type {
  AcceptInvitationInput,
  AddGoalContributionInput,
  CreateInvitationInput,
  CreateSharedGoalInput,
  CreateSharedWorkspaceInput,
  SharedGoalDTO,
  WorkspaceInvitationDTO,
  WorkspaceSummaryDTO,
} from '@ahorroapp/shared';
import type { AppPrismaClient } from '../../../infrastructure/prisma/client';
import { NotFoundError, UnauthorizedError, ValidationError } from '../../../shared-kernel/Errors';
import { assertWorkspaceAccess } from './workspaceAccess';

const INVITATION_TTL_HOURS = 72;

export class WorkspaceAppService {
  private readonly prisma: AppPrismaClient;

  constructor(prisma: AppPrismaClient) {
    this.prisma = prisma;
  }

  public async listWorkspaces(userId: string): Promise<WorkspaceSummaryDTO[]> {
    const memberships = await this.prisma.workspaceMembership.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { joinedAt: 'asc' },
    });

    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      type: m.workspace.type,
      baseCurrency: m.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: m.role,
    }));
  }

  public async createSharedWorkspace(
    userId: string,
    input: CreateSharedWorkspaceInput,
  ): Promise<WorkspaceSummaryDTO> {
    const baseCurrency = input.baseCurrency ?? 'ARS';

    const workspace = await this.prisma.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: input.name,
          type: 'SHARED',
          baseCurrency,
        },
      });

      await tx.workspaceMembership.create({
        data: {
          workspaceId: ws.id,
          userId,
          role: 'OWNER',
        },
      });

      const plan = await tx.savingsPlan.create({
        data: {
          workspaceId: ws.id,
          stage: 'ONBOARDING',
          targetEmergencyMonths: 3,
          fixedExpensesReference: '0.00',
          currency: baseCurrency,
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

      return ws;
    });

    return {
      id: workspace.id,
      name: workspace.name,
      type: workspace.type,
      baseCurrency: workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: 'OWNER',
    };
  }

  public async createInvitation(
    userId: string,
    workspaceId: string,
    input: CreateInvitationInput,
  ): Promise<WorkspaceInvitationDTO> {
    const membership = await assertWorkspaceAccess(this.prisma, userId, workspaceId);
    if (membership.workspace.type !== 'SHARED') {
      throw new ValidationError('Solo se pueden enviar invitaciones a un workspace compartido', 'WORKSPACE_NOT_SHARED');
    }
    if (membership.role !== 'OWNER') {
      throw new UnauthorizedError('Solo el owner del workspace puede invitar miembros', 'NOT_WORKSPACE_OWNER');
    }

    const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000);

    const invitation = await this.prisma.workspaceInvitation.create({
      data: {
        workspaceId,
        invitedEmail: input.invitedEmail.toLowerCase(),
        inviteCode,
        status: 'PENDING',
        expiresAt,
      },
    });

    return {
      id: invitation.id,
      workspaceId: invitation.workspaceId,
      invitedEmail: invitation.invitedEmail,
      inviteCode: invitation.inviteCode,
      status: invitation.status,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  public async acceptInvitation(userId: string, input: AcceptInvitationInput): Promise<WorkspaceSummaryDTO> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }

    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { inviteCode: input.code.trim().toUpperCase() },
      include: { workspace: true },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new NotFoundError('Invitacion no encontrada o ya utilizada', 'INVITATION_INVALID');
    }

    if (invitation.expiresAt <= new Date()) {
      await this.prisma.workspaceInvitation.update({
        where: { id: invitation.id },
        data: { status: 'EXPIRED' },
      });
      throw new ValidationError('La invitacion expiro', 'INVITATION_EXPIRED');
    }

    if (invitation.invitedEmail.toLowerCase() !== user.email.toLowerCase()) {
      throw new UnauthorizedError('Esta invitacion corresponde a otro email', 'INVITATION_EMAIL_MISMATCH');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.workspaceMembership.upsert({
        where: {
          workspaceId_userId: { workspaceId: invitation.workspaceId, userId },
        },
        update: {},
        create: {
          workspaceId: invitation.workspaceId,
          userId,
          role: 'MEMBER',
        },
      });

      await tx.workspaceInvitation.update({
        where: { id: invitation.id },
        data: { status: 'ACCEPTED' },
      });
    });

    return {
      id: invitation.workspace.id,
      name: invitation.workspace.name,
      type: invitation.workspace.type,
      baseCurrency: invitation.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: 'MEMBER',
    };
  }

  public async listSharedGoals(userId: string, workspaceId: string): Promise<SharedGoalDTO[]> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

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

    return goals.map((goal) => this.mapGoal(goal));
  }

  public async createSharedGoal(
    userId: string,
    workspaceId: string,
    input: CreateSharedGoalInput,
  ): Promise<SharedGoalDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    let parsedTargetDate: Date | null = null;
    if (input.targetDate) {
      parsedTargetDate = new Date(input.targetDate);
      if (Number.isNaN(parsedTargetDate.getTime())) {
        throw new ValidationError('Fecha objetivo invalida', 'INVALID_DATE');
      }
    }

    const goal = await this.prisma.sharedGoal.create({
      data: {
        workspaceId,
        title: input.title,
        targetAmount: input.targetAmount,
        currency: input.currency,
        targetDate: parsedTargetDate,
      },
      include: {
        contributions: {
          include: { user: true },
        },
      },
    });

    return this.mapGoal(goal);
  }

  public async addGoalContribution(
    userId: string,
    workspaceId: string,
    goalId: string,
    input: AddGoalContributionInput,
  ): Promise<SharedGoalDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const goal = await this.prisma.sharedGoal.findFirst({
      where: { id: goalId, workspaceId },
    });
    if (!goal) {
      throw new NotFoundError('Meta no encontrada en este workspace', 'GOAL_NOT_FOUND');
    }

    await this.prisma.goalContribution.create({
      data: {
        sharedGoalId: goalId,
        userId,
        amount: input.amount,
        note: input.note ?? null,
      },
    });

    const updated = await this.prisma.sharedGoal.findUniqueOrThrow({
      where: { id: goalId },
      include: {
        contributions: {
          include: { user: true },
          orderBy: { contributedAt: 'desc' },
        },
      },
    });

    return this.mapGoal(updated);
  }

  private mapGoal(goal: {
    id: string;
    workspaceId: string;
    title: string;
    targetAmount: { toFixed: (d?: number) => string };
    currency: string;
    targetDate: Date | null;
    contributions: Array<{
      id: string;
      userId: string;
      amount: { toFixed: (d?: number) => string };
      note: string | null;
      contributedAt: Date;
      user: { displayName: string };
    }>;
  }): SharedGoalDTO {
    const target = new Decimal(goal.targetAmount.toFixed(2));
    const current = goal.contributions.reduce(
      (acc, c) => acc.plus(c.amount.toFixed(2)),
      new Decimal(0),
    );
    const pct = target.gt(0)
      ? Decimal.min(100, current.dividedBy(target).times(100)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0);

    return {
      id: goal.id,
      workspaceId: goal.workspaceId,
      title: goal.title,
      targetAmount: target.toFixed(2),
      currentAmount: current.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      progressPct: pct.toFixed(2),
      currency: goal.currency === 'USD' ? 'USD' : 'ARS',
      targetDate: goal.targetDate ? goal.targetDate.toISOString().slice(0, 10) : null,
      contributions: goal.contributions.map((c) => ({
        id: c.id,
        userId: c.userId,
        userName: c.user.displayName,
        amount: c.amount.toFixed(2),
        note: c.note,
        contributedAt: c.contributedAt.toISOString(),
      })),
    };
  }
}
