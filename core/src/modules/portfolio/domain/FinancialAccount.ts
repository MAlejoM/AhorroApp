import { Entity } from '../../../shared-kernel/Entity';
import { DomainError, ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';

export interface FinancialAccountProps {
  workspaceId: string;
  ownerUserId: string;
  name: string;
  balance: Money;
  isLiquidEmergency: boolean;
  visibility: 'PRIVATE_TO_OWNER' | 'WORKSPACE_SHARED';
  isArchived: boolean;
  lastReconciledAt: Date;
}

export class FinancialAccount extends Entity<FinancialAccountProps> {
  private constructor(id: string, props: FinancialAccountProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: FinancialAccountProps): FinancialAccount {
    return new FinancialAccount(id, props);
  }

  public get balance(): Money {
    return this.props.balance;
  }
  public get isArchived(): boolean {
    return this.props.isArchived;
  }

  public reconcile(actualBalance: Money, at: Date = new Date()): void {
    if (this.props.isArchived) {
      throw new DomainError('No se puede conciliar una cuenta archivada', 'ACCOUNT_ARCHIVED');
    }
    if (actualBalance.isNegative()) {
      throw new ValidationError('El saldo no puede ser negativo', 'INVALID_ACCOUNT_BALANCE');
    }
    this.props.balance = actualBalance;
    this.props.lastReconciledAt = at;
  }

  public adjust(delta: Money): void {
    if (this.props.isArchived) {
      throw new DomainError('No se puede ajustar una cuenta archivada', 'ACCOUNT_ARCHIVED');
    }
    const next = this.props.balance.add(delta);
    if (next.isNegative()) {
      throw new ValidationError('El ajuste dejaria la cuenta con saldo negativo', 'INSUFFICIENT_BALANCE');
    }
    this.props.balance = next;
  }

  public archive(): void {
    this.props.isArchived = true;
  }
}
