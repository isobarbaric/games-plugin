import { readFile } from 'node:fs/promises';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { expectedTools } from './contract';

const sourceRoot = new URL('../../plugin/sidequest/', import.meta.url);
const manifestSchema = z.object({
  $schema: z.literal('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json'),
  name: z.literal('sidequest'), version: z.string().regex(/^\d+\.\d+\.\d+$/),
  description: z.string().min(1), repository: z.url(),
  extensions: z.object({ 'com.openai': z.object({ interface: z.object({
    displayName: z.string().min(1).max(30), shortDescription: z.string().min(1).max(30),
    longDescription: z.string().min(1).max(4000), category: z.literal('Entertainment'),
    logo: z.literal('./assets/sidequest.svg'), logoDark: z.literal('./assets/sidequest-dark.svg'),
    composerIcon: z.literal('./assets/sidequest-outline-black.svg'), composerIconDark: z.literal('./assets/sidequest-outline-white.svg'),
    capabilities: z.array(z.string()), defaultPrompt: z.array(z.string().min(1).max(128)).max(3),
  }).strict() }).strict() }).strict(),
}).strict();

async function readSkill(name: string) {
  const skill = await readFile(new URL(`skills/${name}/SKILL.md`, sourceRoot), 'utf8');
  const frontmatter = /^---\n([\s\S]+?)\n---\n/.exec(skill);
  if (!frontmatter) throw new Error(`Missing frontmatter in ${name}.`);
  z.object({ name: z.literal(name), description: z.string().min(1) }).strict().parse(parseYaml(frontmatter[1]));
  return skill;
}

export async function readPluginSource() {
  const manifest = manifestSchema.parse(JSON.parse(await readFile(new URL('plugin.json', sourceRoot), 'utf8')));
  const playGames = await readSkill('play-games');
  const createGame = await readSkill('create-game');
  const exampleGame = await readFile(new URL('skills/create-game/assets/blackout.html', sourceRoot));
  for (const name of expectedTools) {
    if (![createGame, playGames].some(skill => skill.includes('`' + name + '`'))) throw new Error(`Skill is missing ${name}.`);
  }
  const lightIcon = await readFile(new URL(manifest.extensions['com.openai'].interface.logo, sourceRoot));
  const darkIcon = await readFile(new URL(manifest.extensions['com.openai'].interface.logoDark, sourceRoot));
  const composerIcon = await readFile(new URL(manifest.extensions['com.openai'].interface.composerIcon, sourceRoot));
  const composerIconDark = await readFile(new URL(manifest.extensions['com.openai'].interface.composerIconDark, sourceRoot));
  const createInterface = await readFile(new URL('skills/create-game/agents/openai.yaml', sourceRoot));
  const playInterface = await readFile(new URL('skills/play-games/agents/openai.yaml', sourceRoot));
  return { manifest, playGames, createInterface, playInterface, lightIcon, darkIcon, composerIcon, composerIconDark, createGame, exampleGame };
}
