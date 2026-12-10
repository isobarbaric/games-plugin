import { strToU8, unzipSync, zipSync } from 'fflate';
import { validateEndpoint } from './contract';
import { readPluginSource } from './source';

export async function buildPluginArchive(endpoint: URL): Promise<Uint8Array> {
  const { manifest, playGames, createInterface, playInterface, lightIcon, darkIcon, composerIcon, composerIconDark, createGame, exampleGame } = await readPluginSource();
  const connection = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { 'sidequest': { type: 'streamable-http', url: validateEndpoint(endpoint.href).href } },
  };
  // note: an explicit inventory prevents source files, credentials, and dependencies entering the upload
  const files = {
    'sidequest/assets/sidequest.svg': lightIcon,
    'sidequest/assets/sidequest-dark.svg': darkIcon,
    'sidequest/assets/sidequest-outline-black.svg': composerIcon,
    'sidequest/assets/sidequest-outline-white.svg': composerIconDark,
    'sidequest/plugin.json': strToU8(JSON.stringify(manifest, null, 2) + '\n'),
    'sidequest/mcp.json': strToU8(JSON.stringify(connection, null, 2) + '\n'),
    'sidequest/skills/create-game/SKILL.md': strToU8(createGame),
    'sidequest/skills/create-game/assets/blackout.html': exampleGame,
    'sidequest/skills/play-games/SKILL.md': strToU8(playGames),
    'sidequest/skills/play-games/agents/openai.yaml': playInterface,
    'sidequest/skills/create-game/agents/openai.yaml': createInterface,
  };
  const archive = zipSync(files);
  const contents = unzipSync(archive);
  for (const [name, data] of Object.entries(files)) {
    if (!contents[name] || !Buffer.from(contents[name]).equals(Buffer.from(data))) throw new Error('Archive validation failed.');
  }
  return archive;
}
