import { Entity } from '../../../shared-kernel/Entity';
import { ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';
import { Percentage } from '../../../shared-kernel/Percentage';
import type { HourlyPoolProjectSpec } from './HourlyPoolCalculator';

export interface IncomeSourceProps {
  workspaceId: string;
  name: string;
  kind: 'FIXED' | 'HOURLY_POOL';
  currency: 'ARS' | 'USD';
  fixedAmount: Money | null;
  projects: HourlyPoolProjectSpec[];
  salesCommissionPct: Percentage;
  companyReinvestmentPct: Percentage;
}

export class IncomeSource extends Entity<IncomeSourceProps> {
  private constructor(id: string, props: IncomeSourceProps) {
    super(id, props);
  }

  public static create(id: string, props: IncomeSourceProps): IncomeSource {
    if (props.name.trim().length < 2) {
      throw new ValidationError('Nombre de fuente invalido', 'INVALID_INCOME_SOURCE');
    }
    if (props.kind === 'FIXED' && (!props.fixedAmount || !props.fixedAmount.isPositive())) {
      throw new ValidationError('Una fuente FIXED requiere un monto positivo', 'INVALID_INCOME_SOURCE');
    }
    if (props.kind === 'HOURLY_POOL' && props.projects.length === 0) {
      throw new ValidationError('Una fuente HOURLY_POOL requiere al menos un proyecto', 'EMPTY_PROJECT_POOL');
    }
    return new IncomeSource(id, props);
  }

  public get kind(): 'FIXED' | 'HOURLY_POOL' {
    return this.props.kind;
  }
  public get name(): string {
    return this.props.name;
  }
}
