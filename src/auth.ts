import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface AuthConfig { issuer: string; audience: string; keys: JWTVerifyGetKey }
export async function authenticate(request: Request, config: AuthConfig | null): Promise<string | null> {
  const authorization = request.headers.get('authorization');
  if (!authorization) return null;
  if (!config) throw new Error('Authentication is not configured');
  const match = /^Bearer (\S+)$/i.exec(authorization);
  if (!match) throw new Error('Invalid authorization header');
  const { payload } = await jwtVerify(match[1], config.keys, {
    issuer: config.issuer, audience: config.audience, algorithms: ['RS256', 'ES256'], requiredClaims: ['sub', 'exp', 'iat'],
  });
  if (!payload.sub?.trim()) throw new Error('Missing subject');
  return JSON.stringify([payload.iss, payload.sub]);
}
export function authConfigFromEnvironment(): AuthConfig | null {
  const { AUTH_ISSUER, AUTH_AUDIENCE, AUTH_JWKS_URL } = process.env;
  if (!AUTH_ISSUER && !AUTH_AUDIENCE && !AUTH_JWKS_URL) return null;
  if (!AUTH_ISSUER || !AUTH_AUDIENCE || !AUTH_JWKS_URL) throw new Error('Incomplete auth configuration');
  const url = new URL(AUTH_JWKS_URL);
  if (url.protocol !== 'https:') throw new Error('JWKS must use HTTPS');
  return { issuer: AUTH_ISSUER, audience: AUTH_AUDIENCE, keys: createRemoteJWKSet(url) };
}
