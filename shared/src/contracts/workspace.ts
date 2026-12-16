import * as v from 'valibot';

const POSITIVE_FIAT_REGEX = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;

export const CreateSharedWorkspaceSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(2, 'Nombre requerido'), v.maxLength(80)),
  baseCurrency: v.optional(v.picklist(['ARS', 'USD']), 'ARS'),
});

export const CreateInvitationSchema = v.object({
  invitedEmail: v.pipe(v.string(), v.trim(), v.email('Email invitado invalido'), v.maxLength(160)),
});

export const AcceptInvitationSchema = v.object({
  code: v.pipe(v.string(), v.trim(), v.minLength(6, 'Codigo de invitacion invalido'), v.maxLength(128)),
});

export const CreateSharedGoalSchema = v.object({
  title: v.pipe(v.string(), v.trim(), v.minLength(2, 'Titulo requerido'), v.maxLength(80)),
  targetAmount: v.pipe(v.string(), v.regex(POSITIVE_FIAT_REGEX, 'Monto objetivo invalido')),
  currency: v.picklist(['ARS', 'USD']),
  targetDate: v.optional(v.pipe(v.string(), v.maxLength(40))),
});

export const AddGoalContributionSchema = v.object({
  amount: v.pipe(v.string(), v.regex(POSITIVE_FIAT_REGEX, 'Monto invalido')),
  note: v.optional(v.pipe(v.string(), v.maxLength(120))),
});

export const UpdateWorkspaceSettingsSchema = v.object({
  name: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2, 'Nombre requerido'), v.maxLength(80))),
  baseCurrency: v.optional(v.picklist(['ARS', 'USD'])),
  canonicalFxRateType: v.optional(v.picklist(['OFICIAL', 'MEP', 'CCL', 'CRYPTO'])),
});

export type CreateSharedWorkspaceInput = v.InferOutput<typeof CreateSharedWorkspaceSchema>;
export type UpdateWorkspaceSettingsInput = v.InferOutput<typeof UpdateWorkspaceSettingsSchema>;
export type CreateInvitationInput = v.InferOutput<typeof CreateInvitationSchema>;
export type AcceptInvitationInput = v.InferOutput<typeof AcceptInvitationSchema>;
export type CreateSharedGoalInput = v.InferOutput<typeof CreateSharedGoalSchema>;
export type AddGoalContributionInput = v.InferOutput<typeof AddGoalContributionSchema>;

export interface WorkspaceInvitationDTO {
  id: string;
  workspaceId: string;
  invitedEmail: string;
  inviteCode: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
}

export interface GoalContributionDTO {
  id: string;
  userId: string | null;
  userName: string;
  amount: string;
  note: string | null;
  contributedAt: string;
}

export interface SharedGoalDTO {
  id: string;
  workspaceId: string;
  title: string;
  targetAmount: string;
  currentAmount: string;
  progressPct: string;
  currency: 'ARS' | 'USD';
  targetDate: string | null;
  contributions: GoalContributionDTO[];
}
