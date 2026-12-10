import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AuthConfig } from './auth';

let cached: AuthConfig | undefined;

export function accessConfig(): AuthConfig | null {
  const issuer = process.env.CF_ACCESS_TEAM_DOMAIN;
  const audience = process.env.CF_ACCESS_AUD;
  if (!issuer || !audience) return null;
  const url = new URL(issuer);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.cloudflareaccess.com') || url.origin !== issuer)
    throw new Error('Invalid Cloudflare Access team origin');
  if (cached?.issuer === issuer && cached.audience === audience) return cached;
  return cached = { issuer, audience, keys: createRemoteJWKSet(new URL('/cdn-cgi/access/certs', url)) };
}

export async function creatorIdentity(request: Request, config: AuthConfig): Promise<string> {
  const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!assertion) throw new Error('Missing Access assertion');
  const {payload} = await jwtVerify(assertion, config.keys, {
    algorithms: ['RS256'], issuer: config.issuer, audience: config.audience,
    requiredClaims: ['exp', 'iat', 'sub', 'email', 'type'],
  });
  if (payload.type !== 'app' || !payload.sub?.trim() || typeof payload.email !== 'string' || !payload.email.trim())
    throw new Error('A creator account is required');
  return JSON.stringify([config.issuer, payload.sub]);
}

export async function withCreator(request: Request, handle: (owner: string) => Promise<Response>) {
  const config = accessConfig();
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!config) return new Response('Creator sign-in needs a configured Cloudflare Access application.', { status: 503, headers });
  let owner: string;
  try { owner = await creatorIdentity(request, config); }
  catch { return new Response('Open My Games through the Cloudflare Access application to sign in.', { status: 401, headers }); }
  const response = await handle(owner);
  response.headers.set('Cache-Control', headers['Cache-Control']);
  return response;
}
