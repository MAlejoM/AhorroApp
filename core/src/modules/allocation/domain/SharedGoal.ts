import { Entity } from '../../../shared-kernel/Entity';
import { ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';

export interface SharedGoalProps {
  workspaceId: string;
  title: string;
  targetAmount: Money;
  contributedTotal: Money;
  targetDate: Date | null;
}

export class SharedGoal extends Entity<SharedGoalProps> {
  private constructor(id: string, props: SharedGoalProps) {
    super(id, props);
  }

  public static create(id: string, props: SharedGoalProps): SharedGoal {
    if (props.title.trim().length < 2) {
      throw new ValidationError('Titulo de meta invalido', 'INVALID_GOAL_TITLE');
    }
    if (!props.targetAmount.isPositive()) {
      throw new ValidationError('El monto objetivo de la meta debe ser mayor a cero', 'INVALID_GOAL_TARGET');
    }
    return new SharedGoal(id, props);
  }

  public addContribution(amount: Money): void {
    if (!amount.isPositive()) {
      throw new ValidationError('El aporte a la meta debe ser mayor a cero', 'INVALID_CONTRIBUTION');
    }
    this.props.contributedTotal = this.props.contributedTotal.add(amount);
  }

  public get remainingToTarget(): Money {
    const diff = this.props.targetAmount.subtract(this.props.contributedTotal);
    return diff.isNegative() ? Money.zero(this.props.targetAmount.currency) : diff;
  }
}
