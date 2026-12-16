import Decimal from 'decimal.js';
import type { AppPrismaClient } from '../prisma/client';
import type { CanonicalFxRateType } from '../../modules/identity/domain/Workspace';
import type {
  AccountMovementRecord,
  AccountVisibilityVal,
  CopilotSavingsPlanRecord,
  FinancialAccountRecord,
  InstitutionVal,
  IntegrationLevelVal,
  IPortfolioRepository,
  PortfolioWorkspaceAccess,
} from '../../modules/portfolio/domain/IPortfolioRepository';

function toCanonicalFx(raw: unknown): CanonicalFxRateType {
  if (raw === 'OFICIAL' || raw === 'MEP' || raw === 'CCL' || raw === 'CRYPTO') {
    return raw;
  }
  return 'MEP';
}

export class PrismaPortfolioRepository implements IPortfolioRepository {
  private readonly prisma: AppPrismaClient;

  constructor(prisma: AppPrismaClient) {
    this.prisma = prisma;
  }

  public async getWorkspaceAccess(
    userId: string,
    workspaceId: string,
  ): Promise<PortfolioWorkspaceAccess | null> {
    const m = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: { workspace: true },
    });
    if (!m) return null;
    return {
      role: m.role,
      workspace: {
        id: m.workspace.id,
        type: m.workspace.type,
        canonicalFxRateType: toCanonicalFx(m.workspace.canonicalFxRateType),
      },
    };
  }

  public async workspaceExists(workspaceId: string): Promise<boolean> {
    const found = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true },
    });
    return Boolean(found);
  }

  public async listAccounts(
    workspaceId: string,
    filter: { onlyWorkspaceShared: boolean; ownerUserId: string },
  ): Promise<FinancialAccountRecord[]> {
    const rows = await this.prisma.financialAccount.findMany({
      where: {
        workspaceId,
        isArchived: false,
        ...(filter.onlyWorkspaceShared
          ? { visibility: 'WORKSPACE_SHARED' }
          : { OR: [{ visibility: 'WORKSPACE_SHARED' }, { ownerUserId: filter.ownerUserId }] }),
      },
      include: { yieldProfile: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.mapAccountRecord(r));
  }

  public async findAccessibleAccount(
    userId: string,
    workspaceId: string,
    accountId: string,
  ): Promise<FinancialAccountRecord | null> {
    const row = await this.prisma.financialAccount.findFirst({
      where: {
        id: accountId,
        workspaceId,
        isArchived: false,
        OR: [{ visibility: 'WORKSPACE_SHARED' }, { ownerUserId: userId }],
      },
      include: { yieldProfile: true },
    });
    return row ? this.mapAccountRecord(row) : null;
  }

  public async createAccount(params: {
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
  }): Promise<FinancialAccountRecord> {
    const hasYield = Boolean(params.annualNominalRatePct && new Decimal(params.annualNominalRatePct).gt(0));
    const initialDec = new Decimal(params.initialBalance);

    const created = await this.prisma.$transaction(async (tx) => {
      const acc = await tx.financialAccount.create({
        data: {
          workspaceId: params.workspaceId,
          ownerUserId: params.ownerUserId,
          name: params.name,
          institution: params.institution,
          integrationLevel: params.integrationLevel,
          visibility: params.visibility,
          currency: params.currency,
          cachedBalance: params.initialBalance,
          isLiquidEmergency: params.isLiquidEmergency,
          lastReconciledAt: params.now,
          ...(hasYield
            ? {
                yieldProfile: {
                  create: {
                    annualNominalRate: params.annualNominalRatePct ?? '0',
                    anchorBalance: params.initialBalance,
                    anchorDate: params.now,
                  },
                },
              }
            : {}),
        },
        include: { yieldProfile: true },
      });

      if (initialDec.gt(0) && typeof tx.accountMovement?.create === 'function') {
        await tx.accountMovement.create({
          data: {
            workspaceId: params.workspaceId,
            accountId: acc.id,
            kind: 'RECONCILIATION',
            amount: params.initialBalance,
            balanceAfter: params.initialBalance,
            note: 'Saldo inicial',
            occurredAt: params.now,
          },
        });
      }

      return acc;
    });

    return this.mapAccountRecord(created);
  }

  public async updateAccount(params: {
    account: FinancialAccountRecord;
    name?: string;
    institution?: InstitutionVal;
    isLiquidEmergency?: boolean;
    visibility?: AccountVisibilityVal;
    annualNominalRatePct?: string | null;
    now: Date;
  }): Promise<FinancialAccountRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      let nextIntegrationLevel = params.account.integrationLevel;

      if (params.annualNominalRatePct !== undefined) {
        const nextRate = params.annualNominalRatePct ? new Decimal(params.annualNominalRatePct) : new Decimal(0);
        if (nextRate.gt(0)) {
          nextIntegrationLevel = 'AUTO_YIELD';
          if (params.account.yieldProfile) {
            await tx.yieldProfile.update({
              where: { id: params.account.yieldProfile.id },
              data: {
                annualNominalRate: nextRate.toFixed(6),
                anchorBalance: params.account.cachedBalance,
                anchorDate: params.now,
              },
            });
          } else {
            await tx.yieldProfile.create({
              data: {
                financialAccountId: params.account.id,
                annualNominalRate: nextRate.toFixed(6),
                anchorBalance: params.account.cachedBalance,
                anchorDate: params.now,
              },
            });
          }
        } else {
          nextIntegrationLevel = 'SMART_IMPORT_MANUAL';
          if (params.account.yieldProfile) {
            await tx.yieldProfile.delete({ where: { id: params.account.yieldProfile.id } });
          }
        }
      }

      return tx.financialAccount.update({
        where: { id: params.account.id },
        data: {
          ...(params.name !== undefined ? { name: params.name } : {}),
          ...(params.institution !== undefined ? { institution: params.institution } : {}),
          ...(params.isLiquidEmergency !== undefined ? { isLiquidEmergency: params.isLiquidEmergency } : {}),
          ...(params.visibility !== undefined ? { visibility: params.visibility } : {}),
          integrationLevel: nextIntegrationLevel,
        },
        include: { yieldProfile: true },
      });
    });

    return this.mapAccountRecord(updated);
  }

  public async archiveAccount(accountId: string): Promise<void> {
    await this.prisma.financialAccount.update({
      where: { id: accountId },
      data: { isArchived: true },
    });
  }

  public async reconcileAccount(params: {
    workspaceId: string;
    account: FinancialAccountRecord;
    actualBalance: string;
    annualNominalRatePct?: string;
    note: string;
    now: Date;
  }): Promise<FinancialAccountRecord> {
    const tnaDec =
      params.annualNominalRatePct !== undefined ? new Decimal(params.annualNominalRatePct) : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      let nextIntegrationLevel = params.account.integrationLevel;

      if (tnaDec !== null && tnaDec.lte(0)) {
        nextIntegrationLevel = 'SMART_IMPORT_MANUAL';
        if (params.account.yieldProfile) {
          await tx.yieldProfile.delete({ where: { id: params.account.yieldProfile.id } });
        }
      } else if (params.account.yieldProfile) {
        await tx.yieldProfile.update({
          where: { id: params.account.yieldProfile.id },
          data: {
            anchorBalance: params.actualBalance,
            anchorDate: params.now,
            ...(tnaDec ? { annualNominalRate: tnaDec.toFixed(6) } : {}),
          },
        });
      } else if (tnaDec && tnaDec.gt(0)) {
        nextIntegrationLevel = 'AUTO_YIELD';
        await tx.yieldProfile.create({
          data: {
            financialAccountId: params.account.id,
            annualNominalRate: tnaDec.toFixed(6),
            anchorBalance: params.actualBalance,
            anchorDate: params.now,
          },
        });
      }

      const accUpdated = await tx.financialAccount.update({
        where: { id: params.account.id },
        data: {
          cachedBalance: params.actualBalance,
          lastReconciledAt: params.now,
          integrationLevel: nextIntegrationLevel,
        },
        include: { yieldProfile: true },
      });

      const prevDec = new Decimal(params.account.cachedBalance);
      const nextDec = new Decimal(params.actualBalance);
      const delta = nextDec.minus(prevDec);

      if (typeof tx.accountMovement?.create === 'function') {
        await tx.accountMovement.create({
          data: {
            workspaceId: params.workspaceId,
            accountId: params.account.id,
            kind: 'RECONCILIATION',
            amount: delta.toString(),
            balanceAfter: params.actualBalance,
            note: params.note,
            occurredAt: params.now,
          },
        });
      }

      return accUpdated;
    });

    return this.mapAccountRecord(updated);
  }

  public async listAccountMovements(
    workspaceId: string,
    accountId: string,
  ): Promise<AccountMovementRecord[]> {
    const rows = await this.prisma.accountMovement.findMany({
      where: { workspaceId, accountId },
      orderBy: { occurredAt: 'desc' },
      take: 50,
    });
    return rows.map((m) => ({
      id: m.id,
      accountId: m.accountId,
      counterpartyAccountId: m.counterpartyAccountId,
      kind: m.kind,
      amount: m.amount.toString(),
      balanceAfter: m.balanceAfter.toString(),
      note: m.note,
      occurredAt: m.occurredAt,
    }));
  }

  public async recordAccountMovement(params: {
    workspaceId: string;
    account: FinancialAccountRecord;
    kind: 'ADJUSTMENT' | 'RECONCILIATION';
    delta: string;
    nextBalance: string;
    note: string | null;
    occurredAt: Date;
    now: Date;
  }): Promise<FinancialAccountRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      if (params.account.yieldProfile) {
        await tx.yieldProfile.update({
          where: { id: params.account.yieldProfile.id },
          data: {
            anchorBalance: params.nextBalance,
            anchorDate: params.now,
          },
        });
      }

      const accUpdated = await tx.financialAccount.update({
        where: { id: params.account.id },
        data: {
          cachedBalance: params.nextBalance,
          lastReconciledAt: params.now,
        },
        include: { yieldProfile: true },
      });

      await tx.accountMovement.create({
        data: {
          workspaceId: params.workspaceId,
          accountId: params.account.id,
          kind: params.kind,
          amount: params.delta,
          balanceAfter: params.nextBalance,
          note: params.note,
          occurredAt: params.occurredAt,
        },
      });

      return accUpdated;
    });

    return this.mapAccountRecord(updated);
  }

  public async transferBetweenAccounts(params: {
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
  }): Promise<{ fromAccount: FinancialAccountRecord; toAccount: FinancialAccountRecord }> {
    const [updatedFrom, updatedTo] = await this.prisma.$transaction(async (tx) => {
      if (params.fromAccount.yieldProfile) {
        await tx.yieldProfile.update({
          where: { id: params.fromAccount.yieldProfile.id },
          data: { anchorBalance: params.fromNextBalance, anchorDate: params.now },
        });
      }
      if (params.toAccount.yieldProfile) {
        await tx.yieldProfile.update({
          where: { id: params.toAccount.yieldProfile.id },
          data: { anchorBalance: params.toNextBalance, anchorDate: params.now },
        });
      }

      const fromRes = await tx.financialAccount.update({
        where: { id: params.fromAccount.id },
        data: { cachedBalance: params.fromNextBalance, lastReconciledAt: params.now },
        include: { yieldProfile: true },
      });

      const toRes = await tx.financialAccount.update({
        where: { id: params.toAccount.id },
        data: { cachedBalance: params.toNextBalance, lastReconciledAt: params.now },
        include: { yieldProfile: true },
      });

      await tx.accountMovement.create({
        data: {
          workspaceId: params.workspaceId,
          accountId: params.fromAccount.id,
          counterpartyAccountId: params.toAccount.id,
          kind: 'TRANSFER_OUT',
          amount: new Decimal(params.debitAmount).negated().toString(),
          balanceAfter: params.fromNextBalance,
          note: params.fromNote,
          occurredAt: params.occurredAt,
        },
      });

      await tx.accountMovement.create({
        data: {
          workspaceId: params.workspaceId,
          accountId: params.toAccount.id,
          counterpartyAccountId: params.fromAccount.id,
          kind: 'TRANSFER_IN',
          amount: params.creditAmount,
          balanceAfter: params.toNextBalance,
          note: params.toNote,
          occurredAt: params.occurredAt,
        },
      });

      return [fromRes, toRes] as const;
    });

    return {
      fromAccount: this.mapAccountRecord(updatedFrom),
      toAccount: this.mapAccountRecord(updatedTo),
    };
  }

  public async getSavingsPlanForCopilot(workspaceId: string): Promise<CopilotSavingsPlanRecord | null> {
    const plan = await this.prisma.savingsPlan.findUnique({
      where: { workspaceId },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!plan) return null;

    const rule = plan.rules[0];
    return {
      id: plan.id,
      stage: plan.stage,
      targetEmergencyMonths: plan.targetEmergencyMonths,
      fixedExpensesReference: plan.fixedExpensesReference.toFixed(2),
      currency: plan.currency,
      rule: rule
        ? {
            fixedPct: rule.fixedPct.toFixed(2),
            freeSpendingPct: rule.freeSpendingPct.toFixed(2),
            savingsPct: rule.savingsPct.toFixed(2),
          }
        : null,
    };
  }

  public async getAllocatedCompanyReinvestments(
    workspaceId: string,
  ): Promise<Array<{ companyReinvestmentUsd: string | null; companyReinvestmentArs: string | null }>> {
    const rows = await this.prisma.incomeEvent.findMany({
      where: { workspaceId, status: 'ALLOCATED' },
      select: { companyReinvestmentUsd: true, companyReinvestmentArs: true },
    });
    return rows.map((r) => ({
      companyReinvestmentUsd: r.companyReinvestmentUsd ? r.companyReinvestmentUsd.toFixed(2) : null,
      companyReinvestmentArs: r.companyReinvestmentArs ? r.companyReinvestmentArs.toFixed(2) : null,
    }));
  }

  public async findFxRateAtOrBefore(
    rateType: CanonicalFxRateType,
    atOrBefore: Date,
  ): Promise<string | null> {
    if (typeof this.prisma.fxRate?.findFirst !== 'function') {
      return null;
    }
    const row = await this.prisma.fxRate.findFirst({
      where: {
        pair: 'USD_ARS',
        rateType,
        observedAt: { lte: atOrBefore },
      },
      orderBy: { observedAt: 'desc' },
    });
    return row ? row.sellRate.toString() : null;
  }

  private mapAccountRecord(acc: {
    id: string;
    workspaceId: string;
    ownerUserId?: string;
    name: string;
    institution: InstitutionVal;
    integrationLevel: IntegrationLevelVal;
    visibility: AccountVisibilityVal;
    currency: string;
    cachedBalance: { toString: () => string };
    isLiquidEmergency: boolean;
    lastReconciledAt: Date;
    yieldProfile: {
      id: string;
      annualNominalRate: { toString: () => string };
      anchorBalance: { toString: () => string };
      anchorDate: Date;
    } | null;
  }): FinancialAccountRecord {
    return {
      id: acc.id,
      workspaceId: acc.workspaceId,
      ownerUserId: acc.ownerUserId ?? '',
      name: acc.name,
      institution: acc.institution,
      integrationLevel: acc.integrationLevel,
      visibility: acc.visibility,
      currency: acc.currency,
      cachedBalance: acc.cachedBalance.toString(),
      isLiquidEmergency: acc.isLiquidEmergency,
      lastReconciledAt: acc.lastReconciledAt,
      yieldProfile: acc.yieldProfile
        ? {
            id: acc.yieldProfile.id,
            annualNominalRate: acc.yieldProfile.annualNominalRate.toString(),
            anchorBalance: acc.yieldProfile.anchorBalance.toString(),
            anchorDate: acc.yieldProfile.anchorDate,
          }
        : null,
    };
  }
}
