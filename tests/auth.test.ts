import { expect, test } from 'vitest';
import { SignJWT, generateKeyPair, exportJWK, createLocalJWKSet } from 'jose';
import { authenticate } from '../src/auth';

test('JWT verification requires signature, issuer, audience and expiry', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  const config = { issuer: 'https://issuer.example', audience: 'catalog', keys };
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('alice')
    .setIssuer(config.issuer).setAudience(config.audience).setIssuedAt().setExpirationTime('5m').sign(privateKey);
  const request = new Request('https://catalog.example', { headers: { Authorization: `Bearer ${token}` } });
  expect(await authenticate(request, config)).toBe(JSON.stringify([config.issuer, 'alice']));
  await expect(authenticate(request, { ...config, audience: 'wrong' })).rejects.toThrow();
  await expect(authenticate(request, { ...config, issuer: 'https://wrong.example' })).rejects.toThrow();
  await expect(authenticate(request, null)).rejects.toThrow();
  expect(await authenticate(new Request('https://catalog.example', { headers: { 'x-user-id': 'forged' } }), config)).toBeNull();
});


test('expired and differently signed tokens are rejected', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const config = { issuer: 'https://issuer.example', audience: 'catalog', keys: createLocalJWKSet({ keys: [await exportJWK(publicKey)] }) };
  const forgedKeys = await generateKeyPair('RS256');
  const forged = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('alice').setIssuer(config.issuer)
    .setAudience(config.audience).setIssuedAt().setExpirationTime('5m').sign(forgedKeys.privateKey);
  await expect(authenticate(new Request('https://catalog.example', { headers: { Authorization: `Bearer ${forged}` } }), config)).rejects.toThrow();
  const alreadyExpired = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('alice').setIssuer(config.issuer)
    .setAudience(config.audience).setIssuedAt(1).setExpirationTime(2).sign(privateKey);
  await expect(authenticate(new Request('https://catalog.example', { headers: { Authorization: `Bearer ${alreadyExpired}` } }), config)).rejects.toThrow();
});

