import type { FxRateDTO } from '@ahorroapp/shared';

export interface IFxRateProvider {
  getLatestRates(forceRefresh?: boolean): Promise<FxRateDTO[]>;
  getReferenceRate(rateType: 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO'): Promise<string>;
}
