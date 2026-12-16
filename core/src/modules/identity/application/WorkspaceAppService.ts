import crypto from 'node:crypto';
import Decimal from 'decimal.js';
import {
  AcceptInvitationSchema,
  AddGoalContributionSchema,
  CreateInvitationSchema,
  CreateSharedGoalSchema,
  CreateSharedWorkspaceSchema,
  UpdateWorkspaceSettingsSchema,
  type AcceptInvitationInput,
  type AddGoalContributionInput,
  type CreateInvitationInput,
  type CreateSharedGoalInput,
  type CreateSharedWorkspaceInput,
  type SharedGoalDTO,
  type UpdateWorkspaceSettingsInput,
  type WorkspaceInvitationDTO,
  type WorkspaceSummaryDTO,
} from '@ahorroapp/shared';
import type { IEmailSender } from '../../../infrastructure/email/IEmailSender';
import { NoopEmailSender } from '../../../infrastructure/email/NoopEmailSender';
import { parseArgentinaInputDate } from '../../../shared-kernel/Dates';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared-kernel/Errors';
import { validateInput } from '../../../shared-kernel/validateInput';
import type {
  IIdentityRepository,
  SharedGoalRecord,
  WorkspaceMembershipRecord,
} from '../domain/IIdentityRepository';

const INVITATION_TTL_HOURS = 72;

function hashInviteCode(rawCode: string): string {
  return crypto.createHash('sha256').update(rawCode.trim().toLowerCase()).digest('hex');
}

export class WorkspaceAppService {
  private readonly identityRepo: IIdentityRepository;
  private readonly emailSender: IEmailSender;

  constructor(identityRepo: IIdentityRepository, emailSender: IEmailSender = new NoopEmailSender()) {
    this.identityRepo = identityRepo;
    this.emailSender = emailSender;
  }

  public async listWorkspaces(userId: string): Promise<WorkspaceSummaryDTO[]> {
    const memberships = await this.identityRepo.listUserMemberships(userId);
    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      type: m.workspace.type,
      baseCurrency: m.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: m.role,
      canonicalFxRateType: m.workspace.canonicalFxRateType,
    }));
  }

  public async createSharedWorkspace(
    userId: string,
    rawInput: CreateSharedWorkspaceInput,
  ): Promise<WorkspaceSummaryDTO> {
    const input = validateInput(CreateSharedWorkspaceSchema, rawInput);
    const baseCurrency = input.baseCurrency ?? 'ARS';
    const workspace = await this.identityRepo.createSharedWorkspace({
      userId,
      name: input.name,
      baseCurrency,
    });

    return {
      id: workspace.id,
      name: workspace.name,
      type: workspace.type,
      baseCurrency: workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: 'OWNER',
      canonicalFxRateType: workspace.canonicalFxRateType,
    };
  }

  public async updateWorkspaceSettings(
    userId: string,
    workspaceId: string,
    rawInput: UpdateWorkspaceSettingsInput,
  ): Promise<WorkspaceSummaryDTO> {
    const input = validateInput(UpdateWorkspaceSettingsSchema, rawInput);
    const membership = await this.requireMembership(userId, workspaceId);
    if (membership.workspace.type === 'SHARED' && membership.role !== 'OWNER') {
      throw new ForbiddenError(
        'Solo el owner puede modificar la configuracion del workspace',
        'NOT_WORKSPACE_OWNER',
      );
    }

    const updated = await this.identityRepo.updateWorkspaceSettings(workspaceId, input);
    return {
      id: updated.id,
      name: updated.name,
      type: updated.type,
      baseCurrency: updated.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: membership.role,
      canonicalFxRateType: updated.canonicalFxRateType,
    };
  }

  public async createInvitation(
    userId: string,
    workspaceId: string,
    rawInput: CreateInvitationInput,
  ): Promise<WorkspaceInvitationDTO> {
    const input = validateInput(CreateInvitationSchema, rawInput);
    const membership = await this.requireMembership(userId, workspaceId);
    if (membership.workspace.type !== 'SHARED') {
      throw new ValidationError(
        'Solo se pueden enviar invitaciones a un workspace compartido',
        'WORKSPACE_NOT_SHARED',
      );
    }
    if (membership.role !== 'OWNER') {
      throw new ForbiddenError(
        'Solo el owner del workspace puede invitar miembros',
        'NOT_WORKSPACE_OWNER',
      );
    }

    const inviter = await this.identityRepo.findUserById(userId);
    const rawCode = crypto.randomBytes(16).toString('hex');
    const tokenHash = hashInviteCode(rawCode);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 3600 * 1000);
    const invitedEmail = input.invitedEmail.trim().toLowerCase();

    const invitation = await this.identityRepo.createInvitation({
      workspaceId,
      invitedEmail,
      tokenHash,
      expiresAt,
    });

    await this.emailSender.sendWorkspaceInvitation({
      to: invitedEmail,
      workspaceName: membership.workspace.name,
      inviterName: inviter?.displayName ?? 'Un miembro',
      inviteCode: rawCode,
    });

    return {
      id: invitation.id,
      workspaceId: invitation.workspaceId,
      invitedEmail: invitation.invitedEmail,
      inviteCode: rawCode,
      status: invitation.status,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  public async listInvitations(userId: string, workspaceId: string): Promise<WorkspaceInvitationDTO[]> {
    const membership = await this.requireMembership(userId, workspaceId);
    if (membership.role !== 'OWNER') {
      throw new ForbiddenError('Solo el owner puede listar invitaciones', 'NOT_WORKSPACE_OWNER');
    }

    const invitations = await this.identityRepo.listInvitations(workspaceId);
    return invitations.map((inv) => ({
      id: inv.id,
      workspaceId: inv.workspaceId,
      invitedEmail: inv.invitedEmail,
      inviteCode: '********',
      status: inv.status,
      expiresAt: inv.expiresAt.toISOString(),
    }));
  }

  public async revokeInvitation(userId: string, workspaceId: string, invitationId: string): Promise<void> {
    const membership = await this.requireMembership(userId, workspaceId);
    if (membership.role !== 'OWNER') {
      throw new ForbiddenError('Solo el owner puede revocar invitaciones', 'NOT_WORKSPACE_OWNER');
    }

    const ok = await this.identityRepo.revokeInvitation(workspaceId, invitationId);
    if (!ok) {
      throw new NotFoundError('Invitacion pendiente no encontrada', 'INVITATION_NOT_FOUND');
    }
  }

  public async acceptInvitation(
    userId: string,
    rawInput: AcceptInvitationInput,
  ): Promise<WorkspaceSummaryDTO> {
    const input = validateInput(AcceptInvitationSchema, rawInput);
    const user = await this.identityRepo.findUserById(userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
    }
    if (!user.emailVerifiedAt) {
      throw new ForbiddenError(
        'Verifica tu email antes de aceptar una invitacion a un workspace compartido',
        'EMAIL_NOT_VERIFIED',
      );
    }

    const outcome = await this.identityRepo.acceptInvitationAtomic({
      userId,
      userEmail: user.email,
      tokenHash: hashInviteCode(input.code),
      now: new Date(),
    });

    if (outcome.status === 'NOT_FOUND') {
      throw new NotFoundError('Invitacion no encontrada o ya utilizada', 'INVITATION_INVALID');
    }
    if (outcome.status === 'EXPIRED') {
      throw new ValidationError('La invitacion expiro', 'INVITATION_EXPIRED');
    }
    if (outcome.status === 'EMAIL_MISMATCH') {
      throw new ForbiddenError('Esta invitacion corresponde a otro email', 'INVITATION_EMAIL_MISMATCH');
    }

    return {
      id: outcome.workspace.id,
      name: outcome.workspace.name,
      type: outcome.workspace.type,
      baseCurrency: outcome.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS',
      role: 'MEMBER',
      canonicalFxRateType: outcome.workspace.canonicalFxRateType,
    };
  }

  public async listSharedGoals(userId: string, workspaceId: string): Promise<SharedGoalDTO[]> {
    await this.requireMembership(userId, workspaceId);
    const goals = await this.identityRepo.listSharedGoals(workspaceId);
    return goals.map((goal) => this.mapGoal(goal));
  }

  public async createSharedGoal(
    userId: string,
    workspaceId: string,
    rawInput: CreateSharedGoalInput,
  ): Promise<SharedGoalDTO> {
    const input = validateInput(CreateSharedGoalSchema, rawInput);
    await this.requireMembership(userId, workspaceId);

    const parsedTargetDate = input.targetDate ? parseArgentinaInputDate(input.targetDate) : null;
    const goal = await this.identityRepo.createSharedGoal({
      workspaceId,
      title: input.title,
      targetAmount: input.targetAmount,
      currency: input.currency,
      targetDate: parsedTargetDate,
    });
    return this.mapGoal(goal);
  }

  public async addGoalContribution(
    userId: string,
    workspaceId: string,
    goalId: string,
    rawInput: AddGoalContributionInput,
  ): Promise<SharedGoalDTO> {
    const input = validateInput(AddGoalContributionSchema, rawInput);
    await this.requireMembership(userId, workspaceId);

    const goal = await this.identityRepo.addGoalContribution({
      workspaceId,
      goalId,
      userId,
      amount: input.amount,
      note: input.note ?? null,
    });
    if (!goal) {
      throw new NotFoundError('Meta no encontrada en este workspace', 'GOAL_NOT_FOUND');
    }
    return this.mapGoal(goal);
  }

  private async requireMembership(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceMembershipRecord> {
    const membership = await this.identityRepo.findWorkspaceMembership(userId, workspaceId);
    if (!membership) {
      const exists = await this.identityRepo.workspaceExists(workspaceId);
      if (!exists) {
        throw new NotFoundError('Workspace no encontrado', 'WORKSPACE_NOT_FOUND');
      }
      throw new ForbiddenError('No tenes acceso a este workspace', 'WORKSPACE_ACCESS_DENIED');
    }
    return membership;
  }

  private mapGoal(goal: SharedGoalRecord): SharedGoalDTO {
    const target = new Decimal(goal.targetAmount);
    const current = goal.contributions.reduce((acc, c) => acc.plus(c.amount), new Decimal(0));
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
        userName: c.userName,
        amount: c.amount,
        note: c.note,
        contributedAt: c.contributedAt.toISOString(),
      })),
    };
  }
}
