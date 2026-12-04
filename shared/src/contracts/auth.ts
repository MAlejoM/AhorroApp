import * as v from 'valibot';

export const RegisterSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.email('Email invalido')),
  password: v.pipe(
    v.string(),
    v.minLength(8, 'La contrasena debe tener al menos 8 caracteres'),
    v.maxLength(128, 'La contrasena no puede superar 128 caracteres'),
  ),
  displayName: v.pipe(v.string(), v.trim(), v.minLength(2, 'Nombre requerido'), v.maxLength(80)),
  baseCurrency: v.optional(v.picklist(['ARS', 'USD']), 'ARS'),
});

export const LoginSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.email('Email invalido')),
  password: v.pipe(v.string(), v.minLength(1, 'Contrasena requerida')),
  deviceLabel: v.optional(v.pipe(v.string(), v.maxLength(80))),
});

export const RefreshTokenSchema = v.object({
  refreshToken: v.pipe(v.string(), v.minLength(16, 'Refresh token invalido')),
});

export const DeleteAccountSchema = v.object({
  password: v.pipe(v.string(), v.minLength(1, 'Confirma tu contrasena para eliminar la cuenta')),
});

export const UpdateBiometricsSchema = v.object({
  enabled: v.boolean(),
});

export type RegisterInput = v.InferOutput<typeof RegisterSchema>;
export type LoginInput = v.InferOutput<typeof LoginSchema>;
export type RefreshTokenInput = v.InferOutput<typeof RefreshTokenSchema>;
export type DeleteAccountInput = v.InferOutput<typeof DeleteAccountSchema>;
export type UpdateBiometricsInput = v.InferOutput<typeof UpdateBiometricsSchema>;

export interface UserProfileDTO {
  id: string;
  email: string;
  displayName: string;
  biometricsEnabled: boolean;
  createdAt: string;
}

export interface WorkspaceSummaryDTO {
  id: string;
  name: string;
  type: 'PERSONAL' | 'SHARED';
  baseCurrency: 'ARS' | 'USD';
  role: 'OWNER' | 'MEMBER';
}

export interface AuthResponseDTO {
  accessToken: string;
  refreshToken: string;
  user: UserProfileDTO;
  workspaces: WorkspaceSummaryDTO[];
}
