import { strToU8, unzipSync, zipSync } from 'fflate';
import { validateEndpoint } from './contract';
import { readPluginSource } from './source';

export async function buildPluginArchive(endpoint: URL): Promise<Uint8Array> {
  const { manifest, playGames, createInterface, playInterface, lightIcon, darkIcon, createGame, exampleGame } = await readPluginSource();
  const connection = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { 'games-catalog': { type: 'streamable-http', url: validateEndpoint(endpoint.href).href } },
  };
  // note: an explicit inventory prevents source files, credentials, and dependencies entering the upload
  const files = {
    'games-catalog/assets/games.svg': lightIcon,
    'games-catalog/assets/games-dark.svg': darkIcon,
    'games-catalog/plugin.json': strToU8(JSON.stringify(manifest, null, 2) + '\n'),
    'games-catalog/mcp.json': strToU8(JSON.stringify(connection, null, 2) + '\n'),
    'games-catalog/skills/create-game/SKILL.md': strToU8(createGame),
    'games-catalog/skills/create-game/assets/blackout.html': exampleGame,
    'games-catalog/skills/play-games/SKILL.md': strToU8(playGames),
    'games-catalog/skills/play-games/agents/openai.yaml': playInterface,
    'games-catalog/skills/create-game/agents/openai.yaml': createInterface,
  };
  const archive = zipSync(files);
  const contents = unzipSync(archive);
  for (const [name, data] of Object.entries(files)) {
    if (!contents[name] || !Buffer.from(contents[name]).equals(Buffer.from(data))) throw new Error('Archive validation failed.');
  }
  return archive;
}
