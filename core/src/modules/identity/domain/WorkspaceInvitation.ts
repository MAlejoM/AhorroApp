import { Entity } from '../../../shared-kernel/Entity';
import { DomainError } from '../../../shared-kernel/Errors';

export type InvitationStatusType = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';

export interface WorkspaceInvitationProps {
  workspaceId: string;
  invitedEmail: string;
  tokenHash: string;
  status: InvitationStatusType;
  expiresAt: Date;
}

export class WorkspaceInvitation extends Entity<WorkspaceInvitationProps> {
  private constructor(id: string, props: WorkspaceInvitationProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: WorkspaceInvitationProps): WorkspaceInvitation {
    return new WorkspaceInvitation(id, props);
  }

  public get status(): InvitationStatusType {
    return this.props.status;
  }
  public get invitedEmail(): string {
    return this.props.invitedEmail;
  }
  public get workspaceId(): string {
    return this.props.workspaceId;
  }

  private assertPending(now: Date = new Date()): void {
    if (this.props.status !== 'PENDING') {
      throw new DomainError(
        `La invitacion ya fue procesada (${this.props.status})`,
        'INVITATION_NOT_PENDING',
      );
    }
    if (this.props.expiresAt <= now) {
      this.props.status = 'EXPIRED';
      throw new DomainError('La invitacion expiro', 'INVITATION_EXPIRED');
    }
  }

  public accept(claimerEmail: string, now: Date = new Date()): void {
    this.assertPending(now);
    if (claimerEmail.trim().toLowerCase() !== this.props.invitedEmail.toLowerCase()) {
      throw new DomainError('El email no coincide con la invitacion', 'INVITATION_EMAIL_MISMATCH');
    }
    this.props.status = 'ACCEPTED';
  }

  public decline(now: Date = new Date()): void {
    this.assertPending(now);
    this.props.status = 'DECLINED';
  }

  public revoke(): void {
    if (this.props.status !== 'PENDING') {
      throw new DomainError(
        'Solo se pueden revocar invitaciones pendientes',
        'INVITATION_NOT_PENDING',
      );
    }
    this.props.status = 'REVOKED';
  }
}
