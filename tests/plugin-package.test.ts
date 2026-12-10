import { expect, test } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { buildPluginArchive } from '../scripts/plugin/archive';
import { validateEndpoint } from '../scripts/plugin/contract';
import { verifyCatalog } from '../scripts/plugin/connection';

test('private archive contains only manifest, icons, connection and both skill bundles', async () => {
  const archive = await buildPluginArchive(new URL('https://catalog.example/api/mcp'));
  const files = unzipSync(archive);
  expect(Object.keys(files).sort()).toEqual([
    'games-catalog/assets/games-dark.svg', 'games-catalog/assets/games.svg',
    'games-catalog/mcp.json', 'games-catalog/plugin.json',
    'games-catalog/skills/create-game/SKILL.md', 'games-catalog/skills/create-game/agents/openai.yaml',
    'games-catalog/skills/create-game/assets/blackout.html',
    'games-catalog/skills/play-games/SKILL.md', 'games-catalog/skills/play-games/agents/openai.yaml',
  ]);
  const example = files['games-catalog/skills/create-game/assets/blackout.html'];
  expect(example.byteLength).toBeLessThanOrEqual(96 * 1024);
  expect(strFromU8(example)).toContain('sidequest/1');
  const manifest = JSON.parse(strFromU8(files['games-catalog/plugin.json']));
  expect(manifest.extensions['com.openai'].interface.displayName).toBe('Games');
  const ui = manifest.extensions['com.openai'].interface;
  for (const path of [ui.logo, ui.logoDark, ui.composerIcon, ui.composerIconDark]) {
    expect(strFromU8(files['games-catalog/' + path.slice(2)])).toContain('<svg');
  }
  const connection = JSON.parse(strFromU8(files['games-catalog/mcp.json']));
  expect(connection.mcpServers['games-catalog']).toEqual({ type: 'streamable-http', url: 'https://catalog.example/api/mcp' });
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
