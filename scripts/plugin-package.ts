import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateEndpoint } from './plugin/contract';
import { verifyCatalog } from './plugin/connection';
import { buildPluginArchive } from './plugin/archive';

async function main(): Promise<void> {
  if (process.argv.length > 3) throw new Error('Usage: pnpm plugin:package [https://host/api/mcp]');
  const connection = JSON.parse(await readFile(new URL('../plugin/sidequest/mcp.json', import.meta.url), 'utf8'));
  const endpoint = process.argv[2] ?? connection.mcpServers.sidequest.url;
  const url = validateEndpoint(endpoint);
  await verifyCatalog(url);
  const archive = await buildPluginArchive(url);
  const output = resolve('dist/plugins/sidequest.zip');
  await mkdir(resolve('dist/plugins'), { recursive: true });
  await writeFile(output, archive);
  console.log(`Verified eight tools and a public catalog read. Private plugin archive: ${output}`);
}
await main();
