import { describe, expect, it } from 'vitest';
import { AesGcmSecretCipher, ValidationError } from '@ahorroapp/core';

const VALID_HEX_KEY_V1 = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const VALID_HEX_KEY_V2 = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

describe('AesGcmSecretCipher', () => {
  it('encrypts and decrypts secrets roundtrip with unique IVs', () => {
    const cipher = new AesGcmSecretCipher(VALID_HEX_KEY_V1);
    const plaintext = JSON.stringify({ apiKey: 'bin_key_123', apiSecret: 'sec_456' });

    const payload1 = cipher.encrypt(plaintext);
    const payload2 = cipher.encrypt(plaintext);

    expect(payload1.iv).not.toBe(payload2.iv);
    expect(payload1.ciphertext).not.toBe(payload2.ciphertext);
    expect(cipher.decrypt(payload1)).toBe(plaintext);
    expect(cipher.decrypt(payload2)).toBe(plaintext);
  });

  it('supports multi-version keyring rotation and AAD context binding', () => {
    const cipherV1 = new AesGcmSecretCipher({ 1: VALID_HEX_KEY_V1 }, 1);
    const aad = 'ws-1:conn-1:1';
    const payloadV1 = cipherV1.encrypt('binance-secret', aad);

    const cipherV2 = new AesGcmSecretCipher({ 1: VALID_HEX_KEY_V1, 2: VALID_HEX_KEY_V2 }, 2);
    expect(cipherV2.decrypt(payloadV1, aad)).toBe('binance-secret');
    expect(() => cipherV2.decrypt(payloadV1, 'ws-other:conn-1:1')).toThrowError(ValidationError);

    const payloadV2 = cipherV2.encrypt('ppi-secret', 'ws-1:conn-2:2');
    expect(payloadV2.keyVersion).toBe(2);
    expect(cipherV2.decrypt(payloadV2, 'ws-1:conn-2:2')).toBe('ppi-secret');
    expect(() => cipherV1.decrypt(payloadV2, 'ws-1:conn-2:2')).toThrowError(ValidationError);
  });

  it('detects tampering on ciphertext, authTag, or malformed base64', () => {
    const cipher = new AesGcmSecretCipher(VALID_HEX_KEY_V1);
    const payload = cipher.encrypt('my-secret-token');

    const tamperedCiphertext = {
      ...payload,
      ciphertext: Buffer.from('tampered-data').toString('base64'),
    };
    const tamperedTag = {
      ...payload,
      authTag: Buffer.alloc(16, 1).toString('base64'),
    };
    const invalidBase64 = {
      ...payload,
      ciphertext: 'not!valid!base64',
    };

    expect(() => cipher.decrypt(tamperedCiphertext)).toThrowError(ValidationError);
    expect(() => cipher.decrypt(tamperedTag)).toThrowError(ValidationError);
    expect(() => cipher.decrypt(invalidBase64)).toThrowError(ValidationError);
  });

  it('rejects invalid master keys or empty secrets', () => {
    expect(() => new AesGcmSecretCipher('too-short')).toThrowError(ValidationError);
    const cipher = new AesGcmSecretCipher(VALID_HEX_KEY_V1);
    expect(() => cipher.encrypt('')).toThrowError(ValidationError);
  });
});
