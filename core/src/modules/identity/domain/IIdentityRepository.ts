export type UserStatusValue = 'ACTIVE' | 'PENDING_DELETION' | 'DELETED';
export type WorkspaceTypeVal = 'PERSONAL' | 'SHARED';
export type WorkspaceRoleVal = 'OWNER' | 'MEMBER';
export type CanonicalFxVal = 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO';
export type InvitationStatusVal = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';
export type AuthTokenPurposeVal = 'EMAIL_VERIFY' | 'PASSWORD_RESET';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  status: UserStatusValue;
  biometricsEnabled: boolean;
  emailVerifiedAt: Date | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  type: WorkspaceTypeVal;
  baseCurrency: string;
  canonicalFxRateType: CanonicalFxVal;
}

export interface WorkspaceMembershipRecord {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRoleVal;
  workspace: WorkspaceRecord;
}

export interface InvitationRecord {
  id: string;
  workspaceId: string;
  invitedEmail: string;
  tokenHash: string;
  status: InvitationStatusVal;
  expiresAt: Date;
}

export interface GoalContributionRecord {
  id: string;
  userId: string | null;
  userName: string;
  amount: string;
  note: string | null;
  contributedAt: Date;
}

export interface SharedGoalRecord {
  id: string;
  workspaceId: string;
  title: string;
  targetAmount: string;
  currency: string;
  targetDate: Date | null;
  contributions: GoalContributionRecord[];
}

export type RotateRefreshTokenOutcome =
  | { status: 'OK'; userId: string; email: string; deviceLabel: string | null }
  | { status: 'NOT_FOUND' }
  | { status: 'REVOKED' }
  | { status: 'EXPIRED' }
  | { status: 'INACTIVE' };

export type AcceptInvitationOutcome =
  | { status: 'OK'; workspace: WorkspaceRecord }
  | { status: 'NOT_FOUND' }
  | { status: 'EXPIRED' }
  | { status: 'EMAIL_MISMATCH' };

export interface IIdentityRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(userId: string): Promise<UserRecord | null>;
  registerUserWithPersonalWorkspace(params: {
    email: string;
    passwordHash: string;
    displayName: string;
    baseCurrency: 'ARS' | 'USD';
    verifyTokenHash: string;
    verifyExpiresAt: Date;
  }): Promise<UserRecord>;
  recordFailedLogin(userId: string, nextAttempts: number, lockedUntil: Date | null): Promise<void>;
  resetLoginSecurityState(userId: string, newPasswordHash?: string): Promise<void>;
  createRefreshToken(params: {
    userId: string;
    tokenHash: string;
    deviceLabel: string | null;
    expiresAt: Date;
  }): Promise<void>;
  rotateRefreshTokenAtomic(params: {
    tokenHash: string;
    nextTokenHash: string;
    nextExpiresAt: Date;
    now: Date;
  }): Promise<RotateRefreshTokenOutcome>;
  revokeRefreshTokenByHash(tokenHash: string, reason: string, now: Date): Promise<void>;
  createActionToken(params: {
    userId: string;
    purpose: AuthTokenPurposeVal;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  consumeEmailVerificationToken(tokenHash: string, now: Date): Promise<boolean>;
  consumePasswordResetToken(tokenHash: string, newPasswordHash: string, now: Date): Promise<boolean>;
  updatePasswordAndRevokeSessions(userId: string, newPasswordHash: string, now: Date): Promise<void>;
  updateBiometricsEnabled(userId: string, enabled: boolean): Promise<UserRecord>;
  deleteAccountSafely(userId: string, anonymizedEmailHash: string, now: Date): Promise<boolean>;
  listUserMemberships(userId: string): Promise<WorkspaceMembershipRecord[]>;
  findWorkspaceMembership(userId: string, workspaceId: string): Promise<WorkspaceMembershipRecord | null>;
  workspaceExists(workspaceId: string): Promise<boolean>;
  createSharedWorkspace(params: {
    userId: string;
    name: string;
    baseCurrency: 'ARS' | 'USD';
  }): Promise<WorkspaceRecord>;
  updateWorkspaceSettings(
    workspaceId: string,
    patch: { name?: string; baseCurrency?: 'ARS' | 'USD'; canonicalFxRateType?: CanonicalFxVal },
  ): Promise<WorkspaceRecord>;
  createInvitation(params: {
    workspaceId: string;
    invitedEmail: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<InvitationRecord>;
  listInvitations(workspaceId: string): Promise<InvitationRecord[]>;
  revokeInvitation(workspaceId: string, invitationId: string): Promise<boolean>;
  acceptInvitationAtomic(params: {
    userId: string;
    userEmail: string;
    tokenHash: string;
    now: Date;
  }): Promise<AcceptInvitationOutcome>;
  listSharedGoals(workspaceId: string): Promise<SharedGoalRecord[]>;
  createSharedGoal(params: {
    workspaceId: string;
    title: string;
    targetAmount: string;
    currency: 'ARS' | 'USD';
    targetDate: Date | null;
  }): Promise<SharedGoalRecord>;
  addGoalContribution(params: {
    workspaceId: string;
    goalId: string;
    userId: string;
    amount: string;
    note: string | null;
  }): Promise<SharedGoalRecord | null>;
}
