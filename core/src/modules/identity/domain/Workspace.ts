import { Entity } from '../../../shared-kernel/Entity';
import { ValidationError } from '../../../shared-kernel/Errors';

export type WorkspaceTypeValue = 'PERSONAL' | 'SHARED';
export type CanonicalFxRateType = 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO';

export interface WorkspaceProps {
  name: string;
  type: WorkspaceTypeValue;
  baseCurrency: 'ARS' | 'USD';
  canonicalFxRateType: CanonicalFxRateType;
}

export class Workspace extends Entity<WorkspaceProps> {
  private constructor(id: string, props: WorkspaceProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: WorkspaceProps): Workspace {
    return new Workspace(id, props);
  }

  public get name(): string {
    return this.props.name;
  }
  public get type(): WorkspaceTypeValue {
    return this.props.type;
  }
  public get baseCurrency(): 'ARS' | 'USD' {
    return this.props.baseCurrency;
  }
  public get canonicalFxRateType(): CanonicalFxRateType {
    return this.props.canonicalFxRateType;
  }

  public updateSettings(input: {
    name?: string;
    baseCurrency?: 'ARS' | 'USD';
    canonicalFxRateType?: CanonicalFxRateType;
  }): void {
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (trimmed.length < 2) {
        throw new ValidationError('Nombre de workspace invalido', 'INVALID_WORKSPACE_NAME');
      }
      this.props.name = trimmed;
    }
    if (input.baseCurrency !== undefined) {
      this.props.baseCurrency = input.baseCurrency;
    }
    if (input.canonicalFxRateType !== undefined) {
      this.props.canonicalFxRateType = input.canonicalFxRateType;
    }
  }
}
