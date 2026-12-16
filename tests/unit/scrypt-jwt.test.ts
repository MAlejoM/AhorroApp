import { describe, expect, it } from 'vitest';
import {
  JwtHs512Provider,
  ScryptPasswordHasher,
  UnauthorizedError,
  ValidationError,
} from '@ahorroapp/core';

describe('ScryptPasswordHasher & JwtHs512Provider (Crypto-Agility)', () => {
  it('hashes and verifies passwords with versioned scrypt format (N=32768) and supports legacy rehash', async () => {
    const hasher = new ScryptPasswordHasher();
    const hash = await hasher.hash('ClaveSegura2026!');

    expect(hash.startsWith('scrypt$v1$32768$8$1$')).toBe(true);
    expect(await hasher.verify('ClaveSegura2026!', hash)).toBe(true);
    expect(await hasher.verify('OtraClave', hash)).toBe(false);
    expect(hasher.needsRehash(hash)).toBe(false);
    expect(hasher.needsRehash('scrypt$v1$16384$8$1$aa$bb')).toBe(true);
    expect(hasher.needsRehash('$2b$10$legacy')).toBe(true);
  });

  it('signs and verifies HS512 access tokens with issuer/audience and generates hashed refresh tokens', () => {
    const secret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const jwt = new JwtHs512Provider(secret, 900);

    const token = jwt.signAccessToken({ sub: 'user-1', email: 'alejo@ahorro.app' });
    const verified = jwt.verifyAccessToken(token);

    expect(verified.sub).toBe('user-1');
    expect(verified.email).toBe('alejo@ahorro.app');
    expect(() => jwt.verifyAccessToken(`${token}tamper`)).toThrowError(UnauthorizedError);
    expect(() => new JwtHs512Provider('short')).toThrowError(ValidationError);

    const refresh = jwt.generateRefreshToken();
    expect(refresh.rawToken.length).toBeGreaterThan(30);
    expect(jwt.hashRefreshToken(refresh.rawToken)).toBe(refresh.tokenHash);
  });
});
