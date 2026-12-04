import { Entity } from '../../../shared-kernel/Entity';
import { Money } from '../../../shared-kernel/Money';
import { ValidationError } from '../../../shared-kernel/Errors';
import { AllocationRule } from './AllocationRule';

export type SavingsStageType =
  | 'ONBOARDING'
  | 'BUILDING_EMERGENCY_FUND'
  | 'DIVERSIFYING'
  | 'WEALTH_GROWTH';

export interface SavingsPlanProps {
  workspaceId: string;
  stage: SavingsStageType;
  targetEmergencyMonths: number;
  fixedExpensesReference: Money;
  rule: AllocationRule;
}

/**
 * Maquina de estados estrategica del plan de ahorro por etapas.
 */
export class SavingsPlan extends Entity<SavingsPlanProps> {
  private constructor(id: string, props: SavingsPlanProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: SavingsPlanProps): SavingsPlan {
    return new SavingsPlan(id, props);
  }

  public get workspaceId(): string {
    return this.props.workspaceId;
  }
  public get stage(): SavingsStageType {
    return this.props.stage;
  }
  public get targetEmergencyMonths(): number {
    return this.props.targetEmergencyMonths;
  }
  public get fixedExpensesReference(): Money {
    return this.props.fixedExpensesReference;
  }
  public get rule(): AllocationRule {
    return this.props.rule;
  }

  public getTargetEmergencyAmount(): Money {
    return this.props.fixedExpensesReference.multiply(this.props.targetEmergencyMonths).round();
  }

  public configure(
    fixedExpensesReference: Money,
    targetEmergencyMonths: number,
    rule: AllocationRule,
  ): void {
    if (!Number.isInteger(targetEmergencyMonths) || targetEmergencyMonths < 1 || targetEmergencyMonths > 24) {
      throw new ValidationError('Los meses objetivo de colchon deben estar entre 1 y 24', 'INVALID_TARGET_MONTHS');
    }
    if (fixedExpensesReference.isNegative()) {
      throw new ValidationError('El gasto fijo de referencia no puede ser negativo', 'INVALID_EXPENSE_REFERENCE');
    }

    this.props.fixedExpensesReference = fixedExpensesReference;
    this.props.targetEmergencyMonths = targetEmergencyMonths;
    this.props.rule = rule;

    if (this.props.stage === 'ONBOARDING' && fixedExpensesReference.isPositive()) {
      this.props.stage = 'BUILDING_EMERGENCY_FUND';
    }
  }

  /**
   * Evalua transiciones de etapa segun reserva liquida actual y saldo dolarizado.
   */
  public evaluateProgress(liquidReserve: Money, usdPortfolioBalance: Money): void {
    if (this.props.stage === 'ONBOARDING') {
      return;
    }

    const target = this.getTargetEmergencyAmount();
    if (!target.isPositive()) {
      return;
    }

    if (this.props.stage === 'BUILDING_EMERGENCY_FUND') {
      if (liquidReserve.gte(target)) {
        this.props.stage = 'DIVERSIFYING';
        this.addDomainEvent({
          eventName: 'EmergencyFundThresholdReached',
          occurredAt: new Date(),
          aggregateId: this.id,
        });
      }
      return;
    }

    // Si un gasto extraordinario baja la reserva por debajo del 80% de la meta, vuelve a reconstruir colchon
    const safetyFloor = target.percentage(80);
    if (!liquidReserve.gte(safetyFloor)) {
      this.props.stage = 'BUILDING_EMERGENCY_FUND';
      return;
    }

    if (this.props.stage === 'DIVERSIFYING' && usdPortfolioBalance.isPositive()) {
      this.props.stage = 'WEALTH_GROWTH';
    }
  }
}
