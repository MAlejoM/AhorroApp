import { ValidationError } from './Errors';
import { ValueObject } from './ValueObject';

export interface EncryptedSecretProps extends Record<string, unknown> {
  keyVersion: number;
  iv: string;
  authTag: string;
  ciphertext: string;
}

export class EncryptedSecret extends ValueObject<EncryptedSecretProps> {
  private constructor(props: EncryptedSecretProps) {
    super(props);
  }

  public static from(props: EncryptedSecretProps): EncryptedSecret {
    if (!Number.isInteger(props.keyVersion) || props.keyVersion < 1) {
      throw new ValidationError('keyVersion invalida', 'INVALID_ENCRYPTED_PAYLOAD');
    }
    if (!props.iv || !props.authTag || !props.ciphertext) {
      throw new ValidationError('Payload cifrado incompleto', 'INVALID_ENCRYPTED_PAYLOAD');
    }
    return new EncryptedSecret(props);
  }

  public get keyVersion(): number {
    return this.props.keyVersion;
  }
  public get iv(): string {
    return this.props.iv;
  }
  public get authTag(): string {
    return this.props.authTag;
  }
  public get ciphertext(): string {
    return this.props.ciphertext;
  }
}
