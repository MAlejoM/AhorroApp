import crypto from 'node:crypto';
import { ValidationError } from '../../shared-kernel/Errors';
import { EncryptedPayload, ISecretCipher } from './ISecretCipher';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const REQUIRED_KEY_BYTES = 32;

function parseMasterKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
  const keyBuffer = isHex ? Buffer.from(trimmed, 'hex') : Buffer.from(trimmed, 'base64');

  if (keyBuffer.length !== REQUIRED_KEY_BYTES) {
    throw new ValidationError(
      'MASTER_ENCRYPTION_KEY debe tener exactamente 32 bytes (64 hex chars o base64 equivalente)',
      'INVALID_MASTER_KEY',
    );
  }
  return keyBuffer;
}

/**
 * Cifrado simetrico autenticado AES-256-GCM con IV aleatorio por operacion.
 */
export class AesGcmSecretCipher implements ISecretCipher {
  private readonly masterKey: Buffer;
  private readonly keyVersion: number;

  constructor(masterKeyRaw: string, keyVersion = 1) {
    this.masterKey = parseMasterKey(masterKeyRaw);
    this.keyVersion = keyVersion;
  }

  public encrypt(plaintext: string): EncryptedPayload {
    if (!plaintext) {
      throw new ValidationError('No se puede cifrar un secreto vacio', 'EMPTY_SECRET');
    }

    const iv = crypto.randomBytes(IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, this.masterKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });

    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      keyVersion: this.keyVersion,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
    };
  }

  public decrypt(payload: EncryptedPayload): string {
    if (!payload.iv || !payload.authTag || !payload.ciphertext) {
      throw new ValidationError('Payload cifrado incompleto', 'INVALID_ENCRYPTED_PAYLOAD');
    }

    const iv = Buffer.from(payload.iv, 'base64');
    const authTag = Buffer.from(payload.authTag, 'base64');
    const ciphertext = Buffer.from(payload.ciphertext, 'base64');

    if (iv.length !== IV_LENGTH_BYTES || authTag.length !== AUTH_TAG_LENGTH_BYTES) {
      throw new ValidationError('IV o authTag con longitud invalida', 'INVALID_ENCRYPTED_PAYLOAD');
    }

    const decipher = crypto.createDecipheriv(ALGORITHM, this.masterKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  }
}
