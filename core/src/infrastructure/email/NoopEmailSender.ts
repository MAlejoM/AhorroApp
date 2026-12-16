import type {
  IEmailSender,
  SendEmailVerificationParams,
  SendPasswordResetParams,
  SendWorkspaceInvitationParams,
} from './IEmailSender';

export interface RecordedEmail {
  kind: 'EMAIL_VERIFY' | 'PASSWORD_RESET' | 'WORKSPACE_INVITATION';
  to: string;
  token: string;
}

export class NoopEmailSender implements IEmailSender {
  public readonly sent: RecordedEmail[] = [];

  public async sendEmailVerification(params: SendEmailVerificationParams): Promise<void> {
    this.sent.push({ kind: 'EMAIL_VERIFY', to: params.to, token: params.verificationToken });
  }

  public async sendPasswordReset(params: SendPasswordResetParams): Promise<void> {
    this.sent.push({ kind: 'PASSWORD_RESET', to: params.to, token: params.resetToken });
  }

  public async sendWorkspaceInvitation(params: SendWorkspaceInvitationParams): Promise<void> {
    this.sent.push({ kind: 'WORKSPACE_INVITATION', to: params.to, token: params.inviteCode });
  }
}
