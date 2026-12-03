import { describe, expect, it } from 'vitest';
import { AesGcmSecretCipher, ValidationError } from '@ahorroapp/core';

const VALID_HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('AesGcmSecretCipher', () => {
  it('encrypts and decrypts secrets roundtrip with unique IVs', () => {
    const cipher = new AesGcmSecretCipher(VALID_HEX_KEY);
    const plaintext = JSON.stringify({ apiKey: 'bin_key_123', apiSecret: 'sec_456' });

    const payload1 = cipher.encrypt(plaintext);
    const payload2 = cipher.encrypt(plaintext);

    expect(payload1.iv).not.toBe(payload2.iv);
    expect(payload1.ciphertext).not.toBe(payload2.ciphertext);
    expect(cipher.decrypt(payload1)).toBe(plaintext);
    expect(cipher.decrypt(payload2)).toBe(plaintext);
  });

  it('detects tampering on ciphertext or authTag', () => {
    const cipher = new AesGcmSecretCipher(VALID_HEX_KEY);
    const payload = cipher.encrypt('my-secret-token');

    const tamperedCiphertext = {
      ...payload,
      ciphertext: Buffer.from('tampered-data').toString('base64'),
    };
    const tamperedTag = {
      ...payload,
      authTag: Buffer.alloc(16, 1).toString('base64'),
    };

    expect(() => cipher.decrypt(tamperedCiphertext)).toThrow();
    expect(() => cipher.decrypt(tamperedTag)).toThrow();
  });

  it('rejects invalid master keys or empty secrets', () => {
    expect(() => new AesGcmSecretCipher('too-short')).toThrowError(ValidationError);
    const cipher = new AesGcmSecretCipher(VALID_HEX_KEY);
    expect(() => cipher.encrypt('')).toThrowError(ValidationError);
  });
});
