import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { UnauthorizedError, ValidationError } from '../../shared-kernel/Errors';
import { AccessTokenPayload, IJwtProvider } from './IJwtProvider';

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
      expiresIn: this.expiresInSeconds,
    });
  }

  public verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: ['HS512'],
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
