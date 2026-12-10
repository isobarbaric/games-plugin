import { afterEach, expect, test, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { GET } from '../app/creator/sign-in/route';
import { POST } from '../app/creator/mcp/route';
import { useTestCatalog } from './support/database';
import { draft } from './support/listing';

const { service } = useTestCatalog();
vi.mock('../src/catalog-runtime', () => ({ catalogService: () => service, hasCatalogDatabase: () => true }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

test('signed Access users reach their own drafts through the protected browser transport', async () => {
  const team = 'https://sidequest-test.cloudflareaccess.com';
  const origin = 'https://sidequest.example';
  const audience = 'test-audience';
  vi.stubEnv('CF_ACCESS_TEAM_DOMAIN',team);
  vi.stubEnv('CF_ACCESS_AUD',audience);
  vi.stubEnv('MCP_RESOURCE_URL',origin+'/api/mcp');
  vi.stubEnv('DATABASE_URL','test');
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const key = {...await exportJWK(publicKey), kid:'test'};
  vi.stubGlobal('fetch',vi.fn(async (url: string) => {
    expect(String(url)).toBe(team+'/cdn-cgi/access/certs');
    return Response.json({keys:[key]});
  }));
  async function token(sub: string, aud = audience, type = 'app', expires = '5m') {
    return new SignJWT({type,email:sub+'@example.com'}).setProtectedHeader({alg:'RS256',kid:'test'})
      .setIssuer(team).setSubject(sub).setAudience(aud).setIssuedAt().setExpirationTime(expires).sign(privateKey);
  }
  const page = (assertion: string) => GET(new Request(origin+'/creator/sign-in',{headers:{'Cf-Access-Jwt-Assertion':assertion}}));
  const signed = await token('alice');
  expect((await page(signed)).status).toBe(200);
  for (const invalid of ['',await token('alice','wrong'),await token('alice',audience,'org'),await token('alice',audience,'app','-1m')])
    expect((await page(invalid)).status).toBe(401);
  const alice = await service.create(draft(),JSON.stringify([team,'alice']));
  await service.create(draft(),JSON.stringify([team,'bob']));
  const call = (site: string) => POST(new Request(origin+'/creator/mcp',{
    method:'POST',headers:{origin:site,'Cf-Access-Jwt-Assertion':signed,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'list_games',arguments:{owned_only:true}}})
  }));
  expect((await call('https://other.example')).status).toBe(403);
  const result = await call(origin);
  expect(result.headers.get('Cache-Control')).toContain('no-store');
  const raw = await result.text();
  const rpc = JSON.parse(raw.split('\n').find(line => line.startsWith('data: '))?.slice(6) ?? raw);
  expect(rpc.result.structuredContent.data.listings.map((listing: {id:string}) => listing.id)).toEqual([alice.id]);
});

test('an unconfigured portal fails closed', async () => {
  vi.stubEnv('CF_ACCESS_AUD','');
  expect((await GET(new Request('https://catalog.example/creator/sign-in'))).status).toBe(503);
});
