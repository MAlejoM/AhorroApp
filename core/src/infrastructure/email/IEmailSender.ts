export interface SendEmailVerificationParams {
  to: string;
  displayName: string;
  verificationToken: string;
}

export interface SendPasswordResetParams {
  to: string;
  displayName: string;
  resetToken: string;
}

export interface SendWorkspaceInvitationParams {
  to: string;
  workspaceName: string;
  inviterName: string;
  inviteCode: string;
}

export interface IEmailSender {
  sendEmailVerification(params: SendEmailVerificationParams): Promise<void>;
  sendPasswordReset(params: SendPasswordResetParams): Promise<void>;
  sendWorkspaceInvitation(params: SendWorkspaceInvitationParams): Promise<void>;
}
