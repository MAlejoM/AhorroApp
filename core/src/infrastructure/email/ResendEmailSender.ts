import { DomainError } from '../../shared-kernel/Errors';
import type {
  IEmailSender,
  SendEmailVerificationParams,
  SendPasswordResetParams,
  SendWorkspaceInvitationParams,
} from './IEmailSender';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ResendEmailSender implements IEmailSender {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly endpoint: string;

  constructor(apiKey: string, from: string, endpoint = 'https://api.resend.com/emails') {
    this.apiKey = apiKey;
    this.from = from;
    this.endpoint = endpoint;
  }

  public async sendEmailVerification(params: SendEmailVerificationParams): Promise<void> {
    const safeName = escapeHtml(params.displayName);
    const safeToken = escapeHtml(params.verificationToken);
    await this.send({
      to: params.to,
      subject: 'Verifica tu cuenta en AhorroApp',
      html: `<p>Hola ${safeName},</p><p>Usa este codigo de verificacion para activar tu email en AhorroApp:</p><p><strong>${safeToken}</strong></p><p>Expira en 24 horas.</p>`,
    });
  }

  public async sendPasswordReset(params: SendPasswordResetParams): Promise<void> {
    const safeName = escapeHtml(params.displayName);
    const safeToken = escapeHtml(params.resetToken);
    await this.send({
      to: params.to,
      subject: 'Restablecer contrasena en AhorroApp',
      html: `<p>Hola ${safeName},</p><p>Recibimos una solicitud para cambiar tu contrasena. Codigo de recuperacion:</p><p><strong>${safeToken}</strong></p><p>Expira en 30 minutos. Si no fuiste vos, ignora este mensaje.</p>`,
    });
  }

  public async sendWorkspaceInvitation(params: SendWorkspaceInvitationParams): Promise<void> {
    const safeInviter = escapeHtml(params.inviterName);
    const safeWorkspace = escapeHtml(params.workspaceName);
    const safeCode = escapeHtml(params.inviteCode);
    await this.send({
      to: params.to,
      subject: `${safeInviter} te invito al espacio ${safeWorkspace} en AhorroApp`,
      html: `<p>${safeInviter} te invito a compartir el espacio <strong>${safeWorkspace}</strong>.</p><p>Codigo de invitacion:</p><p><strong>${safeCode}</strong></p><p>Expira en 72 horas.</p>`,
    });
  }

  private async send(payload: { to: string; subject: string; html: string }): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new DomainError('No se pudo enviar el email', 'EMAIL_DELIVERY_FAILED');
      }
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError('No se pudo enviar el email', 'EMAIL_DELIVERY_FAILED');
    } finally {
      clearTimeout(timer);
    }
  }
}
