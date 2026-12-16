import { Entity } from '../../../shared-kernel/Entity';
import { Money } from '../../../shared-kernel/Money';
import { DomainError, ValidationError } from '../../../shared-kernel/Errors';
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
   * Sugiere la siguiente etapa recomendada sin mutar el estado (lectura pura).
   */
  public suggestNextStage(liquidReserve: Money, usdPortfolioBalance: Money): SavingsStageType | null {
    if (this.props.stage === 'ONBOARDING') {
      return null;
    }

    const target = this.getTargetEmergencyAmount();
    if (!target.isPositive()) {
      return null;
    }

    if (this.props.stage === 'BUILDING_EMERGENCY_FUND') {
      return liquidReserve.gte(target) ? 'DIVERSIFYING' : null;
    }

    const safetyFloor = target.percentage(80);
    if (!liquidReserve.gte(safetyFloor)) {
      return 'BUILDING_EMERGENCY_FUND';
    }

    if (this.props.stage === 'DIVERSIFYING' && usdPortfolioBalance.isPositive()) {
      return 'WEALTH_GROWTH';
    }

    return null;
  }

  /**
   * Confirma explicitamente una transicion de etapa solicitada por el usuario.
   */
  public confirmStageTransition(targetStage: SavingsStageType): void {
    if (targetStage === 'ONBOARDING') {
      throw new DomainError('No se puede volver a etapa ONBOARDING', 'INVALID_STAGE_TRANSITION');
    }
    if (this.props.stage === targetStage) {
      throw new DomainError('El plan ya se encuentra en esa etapa', 'INVALID_STAGE_TRANSITION');
    }
    if (this.props.stage === 'ONBOARDING' && !this.props.fixedExpensesReference.isPositive()) {
      throw new DomainError(
        'Configura tus gastos fijos de referencia antes de avanzar de etapa',
        'INVALID_STAGE_TRANSITION',
      );
    }

    const allowed: Record<SavingsStageType, SavingsStageType[]> = {
      ONBOARDING: ['BUILDING_EMERGENCY_FUND'],
      BUILDING_EMERGENCY_FUND: ['DIVERSIFYING'],
      DIVERSIFYING: ['BUILDING_EMERGENCY_FUND', 'WEALTH_GROWTH'],
      WEALTH_GROWTH: ['BUILDING_EMERGENCY_FUND', 'DIVERSIFYING'],
    };

    if (!allowed[this.props.stage].includes(targetStage)) {
      throw new DomainError(
        `Transicion de etapa invalida: ${this.props.stage} -> ${targetStage}`,
        'INVALID_STAGE_TRANSITION',
      );
    }

    const prevStage = this.props.stage;
    this.props.stage = targetStage;
    if (prevStage === 'BUILDING_EMERGENCY_FUND' && targetStage === 'DIVERSIFYING') {
      this.addDomainEvent({
        eventName: 'EmergencyFundThresholdReached',
        occurredAt: new Date(),
        aggregateId: this.id,
      });
    }
  }

  /**
   * Evalua transiciones de etapa segun reserva liquida actual y saldo dolarizado.
   */
  public evaluateProgress(liquidReserve: Money, usdPortfolioBalance: Money): void {
    const next = this.suggestNextStage(liquidReserve, usdPortfolioBalance);
    if (!next) {
      return;
    }
    this.confirmStageTransition(next);
  }
}
