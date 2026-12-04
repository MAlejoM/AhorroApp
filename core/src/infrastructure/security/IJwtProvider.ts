export interface AccessTokenPayload {
  sub: string;
  email: string;
}

export interface IJwtProvider {
  signAccessToken(payload: AccessTokenPayload): string;
  verifyAccessToken(token: string): AccessTokenPayload;
  generateRefreshToken(): { rawToken: string; tokenHash: string };
  hashRefreshToken(rawToken: string): string;
}
