import { Entity } from '../../../shared-kernel/Entity';
import { DomainError } from '../../../shared-kernel/Errors';

export type DeletionStatusType = 'REQUESTED' | 'PURGING' | 'COMPLETED' | 'FAILED';

export interface AccountDeletionRequestProps {
  userId: string | null;
  anonymizedEmailHash: string | null;
  status: DeletionStatusType;
  requestedAt: Date;
  completedAt: Date | null;
}

export class AccountDeletionRequest extends Entity<AccountDeletionRequestProps> {
  private constructor(id: string, props: AccountDeletionRequestProps) {
    super(id, props);
  }

  public static createRequested(
    id: string,
    userId: string,
    anonymizedEmailHash: string,
    now: Date = new Date(),
  ): AccountDeletionRequest {
    return new AccountDeletionRequest(id, {
      userId,
      anonymizedEmailHash,
      status: 'REQUESTED',
      requestedAt: now,
      completedAt: null,
    });
  }

  public static reconstitute(id: string, props: AccountDeletionRequestProps): AccountDeletionRequest {
    return new AccountDeletionRequest(id, props);
  }

  public get status(): DeletionStatusType {
    return this.props.status;
  }

  public startPurging(): void {
    if (this.props.status !== 'REQUESTED') {
      throw new DomainError('Solo una solicitud REQUESTED puede iniciar purga', 'INVALID_DELETION_STATE');
    }
    this.props.status = 'PURGING';
  }

  public markCompleted(now: Date = new Date()): void {
    if (this.props.status !== 'PURGING') {
      throw new DomainError('La solicitud debe estar en PURGING para completarse', 'INVALID_DELETION_STATE');
    }
    this.props.status = 'COMPLETED';
    this.props.completedAt = now;
  }

  public markFailed(): void {
    if (this.props.status !== 'PURGING' && this.props.status !== 'REQUESTED') {
      throw new DomainError('No se puede marcar como FAILED una solicitud finalizada', 'INVALID_DELETION_STATE');
    }
    this.props.status = 'FAILED';
  }
}
