import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

const expectedTools = [
  'list_game_listings', 'get_game_listing', 'create_game_listing',
  'update_game_listing', 'publish_game_listing', 'unpublish_game_listing',
];
const sourceRoot = new URL('../plugin/games-catalog/', import.meta.url);
const manifestSchema = z.object({
  $schema: z.literal('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json'),
  name: z.literal('games-catalog'), version: z.string().regex(/^\d+\.\d+\.\d+$/),
  description: z.string().min(1), repository: z.url(),
  extensions: z.object({ 'com.openai': z.object({ interface: z.object({
    displayName: z.string().min(1).max(30), shortDescription: z.string().min(1).max(30),
    longDescription: z.string().min(1).max(4000), category: z.literal('Entertainment'),
    capabilities: z.array(z.string()), defaultPrompt: z.array(z.string().min(1).max(128)).max(3),
  }).strict() }).strict() }).strict(),
}).strict();

export function validateEndpoint(endpoint: string): URL {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) {
    throw new Error('Supply the HTTPS MCP endpoint without credentials, query parameters, or a fragment.');
  }
  return url;
}

export async function verifyCatalog(endpoint: URL, fetchImplementation: typeof fetch = fetch): Promise<void> {
  const client = new Client({ name: 'games-catalog-package-check', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(endpoint, {
    fetch: (url, init) => fetchImplementation(url, { ...init, redirect: 'error',
      signal: AbortSignal.any([...(init?.signal ? [init.signal] : []), AbortSignal.timeout(15000)]) }),
  });
  try {
    await client.connect(transport);
    const discovery = await client.listTools();
    const names = discovery.tools.map(tool => tool.name).sort();
    if (JSON.stringify(names) !== JSON.stringify([...expectedTools].sort()) || discovery.nextCursor) {
      throw new Error('Endpoint does not expose exactly the six Games Catalog tools.');
    }
    const result = await client.callTool({ name: 'list_game_listings', arguments: { page_size: 1 } });
    if (result.isError) throw new Error('Public catalog read failed; check database configuration and migrations.');
    z.object({ data: z.object({ listings: z.array(z.object({ id: z.uuid(), title: z.string() })), next_page: z.number().int().positive().nullable() }) })
      .parse(result.structuredContent);
  } finally { await client.close(); }
}

export async function buildPluginArchive(endpoint: URL): Promise<Uint8Array> {
  const manifest = manifestSchema.parse(JSON.parse(await readFile(new URL('plugin.json', sourceRoot), 'utf8')));
  const skill = await readFile(new URL('skills/manage-game-listings/SKILL.md', sourceRoot), 'utf8');
  const frontmatter = /^---\n([\s\S]+?)\n---\n/.exec(skill);
  if (!frontmatter) throw new Error('Skill frontmatter is missing.');
  z.object({ name: z.literal('manage-game-listings'), description: z.string().min(1) }).strict().parse(parseYaml(frontmatter[1]));
  for (const name of expectedTools) {
    if (!skill.includes('`' + name + '`')) throw new Error(`Skill is missing ${name}.`);
  }
  const connection = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { 'games-catalog': { type: 'streamable-http', url: validateEndpoint(endpoint.href).href } },
  };
  // note: an explicit inventory prevents source files, credentials, and dependencies entering the upload
  const files = {
    'games-catalog/plugin.json': strToU8(JSON.stringify(manifest, null, 2) + '\n'),
    'games-catalog/mcp.json': strToU8(JSON.stringify(connection, null, 2) + '\n'),
    'games-catalog/skills/manage-game-listings/SKILL.md': strToU8(skill),
  };
  const archive = zipSync(files);
  const contents = unzipSync(archive);
  for (const [name, data] of Object.entries(files)) {
    if (!contents[name] || !Buffer.from(contents[name]).equals(Buffer.from(data))) throw new Error('Archive validation failed.');
  }
  return archive;
}

async function main(): Promise<void> {
  const endpoint = process.argv[2];
  if (!endpoint || process.argv.length !== 3) throw new Error('Usage: pnpm plugin:package https://your-deployed-host/api/mcp');
  const url = validateEndpoint(endpoint);
  await verifyCatalog(url);
  const archive = await buildPluginArchive(url);
  const output = resolve('dist/plugins/games-catalog.zip');
  await mkdir(resolve('dist/plugins'), { recursive: true });
  await writeFile(output, archive);
  console.log(`Verified six tools and a public catalog read. Private plugin archive: ${output}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
