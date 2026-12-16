import Decimal from 'decimal.js';
import { Entity } from '../../../shared-kernel/Entity';
import { ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';
import { calculateAccruedDailyYield, type YieldProjection } from './YieldCalculator';

export interface YieldProfileProps {
  financialAccountId: string;
  annualNominalRatePct: string;
  anchorBalance: Money;
  anchorDate: Date;
}

export class YieldProfile extends Entity<YieldProfileProps> {
  private constructor(id: string, props: YieldProfileProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: YieldProfileProps): YieldProfile {
    const rate = new Decimal(props.annualNominalRatePct || '0');
    if (!rate.isFinite() || rate.isNegative()) {
      throw new ValidationError('TNA invalida', 'INVALID_TNA');
    }
    return new YieldProfile(id, props);
  }

  public project(asOf: Date = new Date()): YieldProjection {
    return calculateAccruedDailyYield(
      this.props.anchorBalance,
      this.props.annualNominalRatePct,
      this.props.anchorDate,
      asOf,
    );
  }

  public reanchor(newBalance: Money, newRatePct?: string, at: Date = new Date()): void {
    this.props.anchorBalance = newBalance;
    this.props.anchorDate = at;
    if (newRatePct !== undefined) {
      const rate = new Decimal(newRatePct || '0');
      if (!rate.isFinite() || rate.isNegative()) {
        throw new ValidationError('TNA invalida', 'INVALID_TNA');
      }
      this.props.annualNominalRatePct = newRatePct;
    }
  }
}
