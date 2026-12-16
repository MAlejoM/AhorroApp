import crypto from 'node:crypto';
import { ValidationError } from '../../shared-kernel/Errors';
import { EncryptedPayload, ISecretCipher } from './ISecretCipher';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const REQUIRED_KEY_BYTES = 32;
const STRICT_BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

function decodeStrictBase64(value: string): Buffer | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length % 4 !== 0 || !STRICT_BASE64_REGEX.test(trimmed)) {
    return null;
  }
  return Buffer.from(trimmed, 'base64');
}

function parseMasterKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
  const keyBuffer = isHex ? Buffer.from(trimmed, 'hex') : decodeStrictBase64(trimmed);

  if (!keyBuffer || keyBuffer.length !== REQUIRED_KEY_BYTES) {
    throw new ValidationError(
      'MASTER_ENCRYPTION_KEY debe tener exactamente 32 bytes (64 hex chars o base64 valido equivalente)',
      'INVALID_MASTER_KEY',
    );
  }
  return keyBuffer;
}

/**
 * Cifrado simetrico autenticado AES-256-GCM con soporte multi-version (keyring) y AAD opcional.
 */
export class AesGcmSecretCipher implements ISecretCipher {
  private readonly keyring: Map<number, Buffer>;
  private readonly activeKeyVersion: number;

  constructor(masterKeyOrKeyring: string | Record<number, string>, activeKeyVersion = 1) {
    this.keyring = new Map<number, Buffer>();
    this.activeKeyVersion = activeKeyVersion;

    if (typeof masterKeyOrKeyring === 'string') {
      this.keyring.set(activeKeyVersion, parseMasterKey(masterKeyOrKeyring));
    } else {
      for (const [versionKey, rawKey] of Object.entries(masterKeyOrKeyring)) {
        const version = Number.parseInt(versionKey, 10);
        if (!Number.isInteger(version) || version < 1) {
          throw new ValidationError('Version de clave invalida en keyring', 'INVALID_KEY_VERSION');
        }
        this.keyring.set(version, parseMasterKey(rawKey));
      }
      if (!this.keyring.has(activeKeyVersion)) {
        throw new ValidationError(
          'activeKeyVersion no existe en el keyring provisto',
          'INVALID_KEY_VERSION',
        );
      }
    }
  }

  public encrypt(plaintext: string, aad?: string): EncryptedPayload {
    if (!plaintext) {
      throw new ValidationError('No se puede cifrar un secreto vacio', 'EMPTY_SECRET');
    }

    const activeKey = this.keyring.get(this.activeKeyVersion);
    if (!activeKey) {
      throw new ValidationError('Clave de cifrado activa no disponible', 'UNKNOWN_KEY_VERSION');
    }

    const iv = crypto.randomBytes(IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, activeKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    if (aad) {
      cipher.setAAD(Buffer.from(aad, 'utf8'));
    }

    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      keyVersion: this.activeKeyVersion,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
    };
  }

  public decrypt(payload: EncryptedPayload, aad?: string): string {
    if (!payload.iv || !payload.authTag || !payload.ciphertext) {
      throw new ValidationError('Payload cifrado incompleto', 'INVALID_ENCRYPTED_PAYLOAD');
    }

    const key = this.keyring.get(payload.keyVersion);
    if (!key) {
      throw new ValidationError('Version de clave de cifrado desconocida', 'UNKNOWN_KEY_VERSION');
    }

    const iv = decodeStrictBase64(payload.iv);
    const authTag = decodeStrictBase64(payload.authTag);
    const ciphertext = decodeStrictBase64(payload.ciphertext);

    if (
      !iv ||
      !authTag ||
      !ciphertext ||
      iv.length !== IV_LENGTH_BYTES ||
      authTag.length !== AUTH_TAG_LENGTH_BYTES
    ) {
      throw new ValidationError('IV, authTag o ciphertext invalido', 'INVALID_ENCRYPTED_PAYLOAD');
    }

    try {
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
        authTagLength: AUTH_TAG_LENGTH_BYTES,
      });
      decipher.setAuthTag(authTag);
      if (aad) {
        decipher.setAAD(Buffer.from(aad, 'utf8'));
      }

      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString('utf8');
    } catch {
      throw new ValidationError('No se pudo descifrar o autenticar el secreto', 'DECRYPTION_FAILED');
    }
  }
}
