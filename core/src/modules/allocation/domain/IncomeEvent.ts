import { Entity } from '../../../shared-kernel/Entity';
import { DomainError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';

export type IncomeEventStatusType = 'DRAFT' | 'CONFIRMED' | 'ALLOCATED' | 'CANCELLED';

export interface IncomeEventProps {
  workspaceId: string;
  incomeSourceId: string;
  status: IncomeEventStatusType;
  netAmount: Money;
  occurredAt: Date;
}

export class IncomeEvent extends Entity<IncomeEventProps> {
  private constructor(id: string, props: IncomeEventProps) {
    super(id, props);
  }

  public static createDraft(
    id: string,
    workspaceId: string,
    incomeSourceId: string,
    netAmount: Money,
    occurredAt: Date,
  ): IncomeEvent {
    return new IncomeEvent(id, {
      workspaceId,
      incomeSourceId,
      status: 'DRAFT',
      netAmount,
      occurredAt,
    });
  }

  public static reconstitute(id: string, props: IncomeEventProps): IncomeEvent {
    return new IncomeEvent(id, props);
  }

  public get status(): IncomeEventStatusType {
    return this.props.status;
  }

  public confirm(): void {
    if (this.props.status !== 'DRAFT') {
      throw new DomainError('Solo se puede confirmar un ingreso en DRAFT', 'INVALID_INCOME_TRANSITION');
    }
    this.props.status = 'CONFIRMED';
  }

  public markAllocated(): void {
    if (this.props.status !== 'CONFIRMED') {
      throw new DomainError('Solo se puede asignar un ingreso CONFIRMED', 'INVALID_INCOME_TRANSITION');
    }
    this.props.status = 'ALLOCATED';
  }

  public cancel(): void {
    if (this.props.status !== 'DRAFT' && this.props.status !== 'CONFIRMED') {
      throw new DomainError('No se puede cancelar un ingreso ya ALLOCATED', 'INVALID_INCOME_TRANSITION');
    }
    this.props.status = 'CANCELLED';
  }
}
