import { Entity } from '../../../shared-kernel/Entity';
import { ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';

export interface FreeSpendingBudgetProps {
  workspaceId: string;
  periodStartDate: Date;
  periodEndDate: Date;
  initialAmount: Money;
  remainingAmount: Money;
}

export class FreeSpendingBudget extends Entity<FreeSpendingBudgetProps> {
  private constructor(id: string, props: FreeSpendingBudgetProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: FreeSpendingBudgetProps): FreeSpendingBudget {
    return new FreeSpendingBudget(id, props);
  }

  public get initialAmount(): Money {
    return this.props.initialAmount;
  }
  public get remainingAmount(): Money {
    return this.props.remainingAmount;
  }

  public creditAllocation(amount: Money): void {
    if (!amount.isPositive()) {
      return;
    }
    this.props.initialAmount = this.props.initialAmount.add(amount);
    this.props.remainingAmount = this.props.remainingAmount.add(amount);
  }

  public recordExpense(amount: Money): void {
    if (!amount.isPositive()) {
      throw new ValidationError('El gasto rapido debe ser mayor a cero', 'INVALID_EXPENSE_AMOUNT');
    }
    this.props.remainingAmount = this.props.remainingAmount.subtract(amount);
  }

  public reconcileRemaining(actualRemaining: Money): Money {
    if (actualRemaining.isNegative()) {
      throw new ValidationError('El saldo restante no puede ser negativo', 'INVALID_RECONCILE_AMOUNT');
    }
    const diff = this.props.remainingAmount.subtract(actualRemaining);
    this.props.remainingAmount = actualRemaining;
    return diff;
  }
}
