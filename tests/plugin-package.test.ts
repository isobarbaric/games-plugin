import { expect, test } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { buildPluginArchive } from '../scripts/plugin/archive';
import { validateEndpoint } from '../scripts/plugin/contract';
import { verifyCatalog } from '../scripts/plugin/connection';

test('private archive contains only manifest, icons, connection and both skill bundles', async () => {
  const archive = await buildPluginArchive(new URL('https://catalog.example/api/mcp'));
  const files = unzipSync(archive);
  expect(Object.keys(files).sort()).toEqual([
    'sidequest/assets/sidequest-dark.svg',
    'sidequest/assets/sidequest-outline-black.svg', 'sidequest/assets/sidequest-outline-white.svg',
    'sidequest/assets/sidequest.svg',
    'sidequest/mcp.json', 'sidequest/plugin.json',
    'sidequest/skills/create-game/SKILL.md', 'sidequest/skills/create-game/agents/openai.yaml',
    'sidequest/skills/create-game/assets/blackout.html',
    'sidequest/skills/play-games/SKILL.md', 'sidequest/skills/play-games/agents/openai.yaml',
  ]);
  const example = files['sidequest/skills/create-game/assets/blackout.html'];
  expect(example.byteLength).toBeLessThanOrEqual(96 * 1024);
  expect(strFromU8(example)).toContain('sidequest/1');
  const manifest = JSON.parse(strFromU8(files['sidequest/plugin.json']));
  expect(manifest.extensions['com.openai'].interface.displayName).toBe('Sidequest');
  const ui = manifest.extensions['com.openai'].interface;
  for (const path of [ui.logo, ui.logoDark, ui.composerIcon, ui.composerIconDark]) {
    expect(strFromU8(files['sidequest/' + path.slice(2)])).toContain('<svg');
  }
  const connection = JSON.parse(strFromU8(files['sidequest/mcp.json']));
  expect(connection.mcpServers['sidequest']).toEqual({ type: 'streamable-http', url: 'https://catalog.example/api/mcp' });
});

test('package URLs cannot carry credentials or use plaintext HTTP', () => {
  for (const endpoint of ['http://catalog.example/api/mcp', 'https://user:secret@catalog.example/api/mcp',
    'https://catalog.example/api/mcp?token=secret', 'https://catalog.example/api/mcp#token']) {
    expect(() => validateEndpoint(endpoint)).toThrow();
  }
});

test('an unreachable or unconfigured server fails verification', async () => {
  await expect(verifyCatalog(new URL('https://catalog.example/api/mcp'), async () => new Response('Not configured', { status: 503 })))
    .rejects.toThrow();
});
