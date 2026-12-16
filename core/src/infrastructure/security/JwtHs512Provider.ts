import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { UnauthorizedError, ValidationError } from '../../shared-kernel/Errors';
import { AccessTokenPayload, IJwtProvider } from './IJwtProvider';

const JWT_ISSUER = 'ahorroapp-api';
const JWT_AUDIENCE = 'ahorroapp-client';

export function parseExpiresInSeconds(raw: string, fallbackSeconds = 15 * 60): number {
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) {
    const val = Number.parseInt(trimmed, 10);
    return val > 0 ? val : fallbackSeconds;
  }
  const match = /^(\d+)([smhd])$/.exec(trimmed);
  if (!match) return fallbackSeconds;
  const amount = Number.parseInt(match[1] ?? '0', 10);
  const unit = match[2];
  if (amount <= 0) return fallbackSeconds;
  switch (unit) {
    case 's':
      return amount;
    case 'm':
      return amount * 60;
    case 'h':
      return amount * 3600;
    case 'd':
      return amount * 86400;
    default:
      return fallbackSeconds;
  }
}

export class JwtHs512Provider implements IJwtProvider {
  private readonly secret: string;
  private readonly expiresInSeconds: number;

  constructor(secret: string, expiresInSeconds = 15 * 60) {
    if (!secret || secret.trim().length < 32) {
      throw new ValidationError('JWT_SECRET debe tener al menos 32 caracteres', 'INVALID_JWT_SECRET');
    }
    this.secret = secret;
    this.expiresInSeconds = expiresInSeconds;
  }

  public signAccessToken(payload: AccessTokenPayload): string {
    return jwt.sign({ email: payload.email }, this.secret, {
      algorithm: 'HS512',
      subject: payload.sub,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      jwtid: crypto.randomUUID(),
      expiresIn: this.expiresInSeconds,
    });
  }

  public verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: ['HS512'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }) as jwt.JwtPayload;

      if (!decoded.sub || typeof decoded.email !== 'string') {
        throw new UnauthorizedError('Token de acceso invalido', 'INVALID_TOKEN');
      }

      return {
        sub: decoded.sub,
        email: decoded.email,
      };
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Sesion expirada o token invalido', 'INVALID_TOKEN');
    }
  }

  public generateRefreshToken(): { rawToken: string; tokenHash: string } {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    return {
      rawToken,
      tokenHash: this.hashRefreshToken(rawToken),
    };
  }

  public hashRefreshToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }
}
