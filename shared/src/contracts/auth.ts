import * as v from 'valibot';

const PasswordBounds = v.pipe(
  v.string(),
  v.minLength(8, 'La contrasena debe tener al menos 8 caracteres'),
  v.maxLength(128, 'La contrasena no puede superar 128 caracteres'),
);

export const RegisterSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.email('Email invalido'), v.maxLength(160)),
  password: PasswordBounds,
  displayName: v.pipe(v.string(), v.trim(), v.minLength(2, 'Nombre requerido'), v.maxLength(80)),
  baseCurrency: v.optional(v.picklist(['ARS', 'USD']), 'ARS'),
});

export const LoginSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.email('Email invalido'), v.maxLength(160)),
  password: v.pipe(
    v.string(),
    v.minLength(1, 'Contrasena requerida'),
    v.maxLength(128, 'La contrasena no puede superar 128 caracteres'),
  ),
  deviceLabel: v.optional(v.pipe(v.string(), v.maxLength(80))),
});

export const RefreshTokenSchema = v.object({
  refreshToken: v.optional(v.pipe(v.string(), v.minLength(16, 'Refresh token invalido'), v.maxLength(512))),
});

export const DeleteAccountSchema = v.object({
  password: v.pipe(
    v.string(),
    v.minLength(1, 'Confirma tu contrasena para eliminar la cuenta'),
    v.maxLength(128, 'La contrasena no puede superar 128 caracteres'),
  ),
});

export const UpdateBiometricsSchema = v.object({
  enabled: v.boolean(),
});

export const VerifyEmailSchema = v.object({
  token: v.pipe(v.string(), v.trim(), v.minLength(16, 'Token invalido'), v.maxLength(128)),
});

export const ForgotPasswordSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.email('Email invalido'), v.maxLength(160)),
});

export const ResetPasswordSchema = v.object({
  token: v.pipe(v.string(), v.trim(), v.minLength(16, 'Token invalido'), v.maxLength(128)),
  newPassword: PasswordBounds,
});

export const ChangePasswordSchema = v.object({
  currentPassword: v.pipe(
    v.string(),
    v.minLength(1, 'Contrasena actual requerida'),
    v.maxLength(128, 'La contrasena no puede superar 128 caracteres'),
  ),
  newPassword: PasswordBounds,
});

export type RegisterInput = v.InferOutput<typeof RegisterSchema>;
export type LoginInput = v.InferOutput<typeof LoginSchema>;
export type RefreshTokenInput = v.InferOutput<typeof RefreshTokenSchema>;
export type DeleteAccountInput = v.InferOutput<typeof DeleteAccountSchema>;
export type UpdateBiometricsInput = v.InferOutput<typeof UpdateBiometricsSchema>;
export type VerifyEmailInput = v.InferOutput<typeof VerifyEmailSchema>;
export type ForgotPasswordInput = v.InferOutput<typeof ForgotPasswordSchema>;
export type ResetPasswordInput = v.InferOutput<typeof ResetPasswordSchema>;
export type ChangePasswordInput = v.InferOutput<typeof ChangePasswordSchema>;

export interface UserProfileDTO {
  id: string;
  email: string;
  displayName: string;
  biometricsEnabled: boolean;
  emailVerified: boolean;
  createdAt: string;
}

export interface WorkspaceSummaryDTO {
  id: string;
  name: string;
  type: 'PERSONAL' | 'SHARED';
  baseCurrency: 'ARS' | 'USD';
  role: 'OWNER' | 'MEMBER';
  canonicalFxRateType?: 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO';
}

export interface AuthResponseDTO {
  accessToken: string;
  refreshToken: string;
  user: UserProfileDTO;
  workspaces: WorkspaceSummaryDTO[];
}
