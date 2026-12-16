import type { SavingsStageType } from '../../allocation/domain/SavingsPlan';
import type { CanonicalFxRateType } from '../../identity/domain/Workspace';

export type InstitutionVal =
  | 'MERCADO_PAGO'
  | 'COCOS'
  | 'BINANCE'
  | 'PPI'
  | 'BANK'
  | 'CASH'
  | 'OTHER';
export type IntegrationLevelVal = 'API_READ_ONLY' | 'AUTO_YIELD' | 'SMART_IMPORT_MANUAL';
export type AccountVisibilityVal = 'PRIVATE_TO_OWNER' | 'WORKSPACE_SHARED';
export type MovementKindVal = 'RECONCILIATION' | 'ADJUSTMENT' | 'TRANSFER_IN' | 'TRANSFER_OUT';

export interface PortfolioWorkspaceAccess {
  role: 'OWNER' | 'MEMBER';
  workspace: {
    id: string;
    type: 'PERSONAL' | 'SHARED';
    canonicalFxRateType: CanonicalFxRateType;
  };
}

export interface YieldProfileRecord {
  id: string;
  annualNominalRate: string;
  anchorBalance: string;
  anchorDate: Date;
}

export interface FinancialAccountRecord {
  id: string;
  workspaceId: string;
  ownerUserId: string;
  name: string;
  institution: InstitutionVal;
  integrationLevel: IntegrationLevelVal;
  visibility: AccountVisibilityVal;
  currency: string;
  cachedBalance: string;
  isLiquidEmergency: boolean;
  lastReconciledAt: Date;
  yieldProfile: YieldProfileRecord | null;
}

export interface AccountMovementRecord {
  id: string;
  accountId: string;
  counterpartyAccountId: string | null;
  kind: MovementKindVal;
  amount: string;
  balanceAfter: string;
  note: string | null;
  occurredAt: Date;
}

export interface CopilotSavingsPlanRecord {
  id: string;
  stage: SavingsStageType;
  targetEmergencyMonths: number;
  fixedExpensesReference: string;
  currency: string;
  rule: {
    fixedPct: string;
    freeSpendingPct: string;
    savingsPct: string;
  } | null;
}

export interface IPortfolioRepository {
  getWorkspaceAccess(userId: string, workspaceId: string): Promise<PortfolioWorkspaceAccess | null>;
  workspaceExists(workspaceId: string): Promise<boolean>;
  listAccounts(
    workspaceId: string,
    filter: { onlyWorkspaceShared: boolean; ownerUserId: string },
  ): Promise<FinancialAccountRecord[]>;
  findAccessibleAccount(
    userId: string,
    workspaceId: string,
    accountId: string,
  ): Promise<FinancialAccountRecord | null>;
  createAccount(params: {
    workspaceId: string;
    ownerUserId: string;
    name: string;
    institution: InstitutionVal;
    integrationLevel: IntegrationLevelVal;
    visibility: AccountVisibilityVal;
    currency: string;
    initialBalance: string;
    isLiquidEmergency: boolean;
    annualNominalRatePct?: string;
    now: Date;
  }): Promise<FinancialAccountRecord>;
  updateAccount(params: {
    account: FinancialAccountRecord;
    name?: string;
    institution?: InstitutionVal;
    isLiquidEmergency?: boolean;
    visibility?: AccountVisibilityVal;
    annualNominalRatePct?: string | null;
    now: Date;
  }): Promise<FinancialAccountRecord>;
  archiveAccount(accountId: string): Promise<void>;
  reconcileAccount(params: {
    workspaceId: string;
    account: FinancialAccountRecord;
    actualBalance: string;
    annualNominalRatePct?: string;
    note: string;
    now: Date;
  }): Promise<FinancialAccountRecord>;
  listAccountMovements(workspaceId: string, accountId: string): Promise<AccountMovementRecord[]>;
  recordAccountMovement(params: {
    workspaceId: string;
    account: FinancialAccountRecord;
    kind: 'ADJUSTMENT' | 'RECONCILIATION';
    delta: string;
    nextBalance: string;
    note: string | null;
    occurredAt: Date;
    now: Date;
  }): Promise<FinancialAccountRecord>;
  transferBetweenAccounts(params: {
    workspaceId: string;
    fromAccount: FinancialAccountRecord;
    toAccount: FinancialAccountRecord;
    debitAmount: string;
    creditAmount: string;
    fromNextBalance: string;
    toNextBalance: string;
    fromNote: string;
    toNote: string;
    occurredAt: Date;
    now: Date;
  }): Promise<{ fromAccount: FinancialAccountRecord; toAccount: FinancialAccountRecord }>;
  getSavingsPlanForCopilot(workspaceId: string): Promise<CopilotSavingsPlanRecord | null>;
  getAllocatedCompanyReinvestments(
    workspaceId: string,
  ): Promise<Array<{ companyReinvestmentUsd: string | null; companyReinvestmentArs: string | null }>>;
  findFxRateAtOrBefore(rateType: CanonicalFxRateType, atOrBefore: Date): Promise<string | null>;
}
