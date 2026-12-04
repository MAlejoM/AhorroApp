import crypto from 'node:crypto';
import { IPasswordHasher } from './IPasswordHasher';

const VERSION = 'v1';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: crypto.ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

/**
 * Hasher memory-hard con crypto.scrypt nativo y crypto-agility por prefijo versionado.
 */
export class ScryptPasswordHasher implements IPasswordHasher {
  public async hash(plaintext: string): Promise<string> {
    const salt = crypto.randomBytes(SALT_BYTES);
    const derived = await scryptAsync(plaintext, salt, KEY_LENGTH, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });
    return `scrypt$${VERSION}$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
  }

  public async verify(plaintext: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 7 || parts[0] !== 'scrypt' || parts[1] !== VERSION) {
      return false;
    }

    const n = Number.parseInt(parts[2] ?? '', 10);
    const r = Number.parseInt(parts[3] ?? '', 10);
    const p = Number.parseInt(parts[4] ?? '', 10);
    const saltHex = parts[5] ?? '';
    const hashHex = parts[6] ?? '';

    if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || !saltHex || !hashHex) {
      return false;
    }

    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (salt.length === 0 || expected.length === 0) {
      return false;
    }

    const derived = await scryptAsync(plaintext, salt, expected.length, { N: n, r, p });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }

  public needsRehash(storedHash: string): boolean {
    return !storedHash.startsWith(`scrypt$${VERSION}$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$`);
  }
}
