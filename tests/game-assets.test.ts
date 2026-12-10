import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { GameAssets } from '../src/game-assets';
import { useTestCatalog } from './support/database';
import { draft } from './support/listing';

const { service, database } = useTestCatalog();
const objects = new Map<string, Buffer>();
const assets = new GameAssets(database, () => ({
  async uploadUrl(key) { return key; },
  async read(key) { return objects.get(key)!; },
  async put(key, _mime, bytes) { objects.set(key, bytes); },
}));
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

test('confirmed HTML is private until published and selected by lobby size and current game', async () => {
  const game = await service.create(draft({ description: 'Co-op.' }), 'owner');
  const html = Buffer.from('<!doctype html><title>Co-op</title>');
  const input = {game_id:game.id, sha256:digest(html), asset:{role:'cartridge' as const, content_type:'text/html' as const,
    min_players:2, max_players:3, size_bytes:html.length}};
  await expect(assets.prepare(input,'other')).rejects.toMatchObject({code:'not_found'});
  const upload = await assets.prepare(input,'owner');
  const confirm = {game_id:game.id,upload_id:upload.upload_id,expected_version:1};
  const finish = (version = 1) => assets.complete({...confirm,expected_version:version},'owner','https://catalog.example/api/mcp');
  objects.set(upload.url, Buffer.from('bad'));
  await expect(finish()).rejects.toMatchObject({code:'validation_error'});
  objects.set(upload.url,html);
  await expect(finish(2)).rejects.toMatchObject({code:'conflict'});
  expect(await finish()).toEqual(await finish());
  expect(await assets.next(2,null,null)).toBeNull();
  await service.publish({id:game.id,expected_version:2},'owner');
  expect((await service.get(game.id,null)).cartridge_min_players).toBe(2);
  expect(await assets.next(2,null,null,game.id)).toMatchObject({id:game.id,html:html.toString()});
  expect(await assets.next(2,null,null,'00000000-0000-4000-8000-000000000000')).toBeNull();
  expect(await assets.next(1,null,null,game.id)).toBeNull();
  objects.set(upload.url,Buffer.from('staging overwrite'));
  for (const count of [2,3]) expect(await assets.next(count,null,null)).toMatchObject({id:game.id,html:html.toString()});
  for (const count of [1,4]) expect(await assets.next(count,null,null)).toBeNull();
  expect(await assets.next(2,game.id,null)).toBeNull();
  expect(await assets.next(2,null,digest(html))).toBeNull();
  await service.unpublish({id:game.id,expected_version:3},'owner');
  expect(await assets.next(2,null,null)).toBeNull();
});

test('only an active published thumbnail can be fetched', async () => {
  const game = await service.create(draft({description:'Thumbnail test'}),'alice');
  const bytes = Buffer.from('89504e470d0a1a0a','hex');
  const input = {game_id:game.id,sha256:digest(bytes),asset:{role:'thumbnail' as const,content_type:'image/png' as const,size_bytes:bytes.length}};
  const upload = await assets.prepare(input,'alice');
  objects.set(upload.url,bytes);
  const confirm = {game_id:game.id,upload_id:upload.upload_id,expected_version:1};
  await expect(assets.complete(confirm,'bob','https://catalog.example')).rejects.toMatchObject({code:'not_found'});
  await assets.complete(confirm,'alice','https://catalog.example');
  expect(await assets.thumbnail(upload.upload_id)).toBeUndefined();
  await service.publish({id:game.id,expected_version:2},'alice');
  expect(await assets.thumbnail(upload.upload_id)).toEqual({mime:'image/png',data:bytes});
  await service.update({id:game.id,expected_version:3,changes:{thumbnail_url:null}},'alice');
  expect(await assets.thumbnail(upload.upload_id)).toBeUndefined();
});
