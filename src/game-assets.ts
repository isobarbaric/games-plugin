import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CatalogError, ErrorCode } from './catalog-error';
import type { Database } from './database';
import { ListingRepository } from './repository';
import { r2Storage, type AssetStorage } from './r2';

const asset = z.discriminatedUnion('role', [
  z.object({ role: z.literal('thumbnail'), content_type: z.enum(['image/png','image/jpeg','image/webp']),
    size_bytes: z.int().min(1).max(4 * 1024 * 1024) }).strict(),
  z.object({ role: z.literal('cartridge'), content_type: z.literal('text/html'),
    size_bytes: z.int().min(1).max(96 * 1024), min_players: z.int().min(1).max(4), max_players: z.int().min(1).max(4) }).strict(),
]);
export const prepareUpload = z.object({ game_id: z.uuid(), sha256: z.string().regex(/^[a-f0-9]{64}$/), asset }).strict();
export const completeUpload = z.object({ game_id: z.uuid(), upload_id: z.uuid(), expected_version: z.int().positive() }).strict();

function fail(code: ErrorCode, message: string): never { throw new CatalogError(code, message); }
function signedIn(owner: string | null) {
  return owner || fail(ErrorCode.Unauthenticated, 'Sign in to upload game files.');
}

function matchesType(data: Buffer, mime: string) {
  if (mime === 'image/png') return data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
  if (mime === 'image/jpeg') return data[0] === 255 && data[1] === 216 && data[2] === 255;
  if (mime === 'image/webp') return data.toString('ascii',0,4) === 'RIFF' && data.toString('ascii',8,12) === 'WEBP';
  try { return /<(?:!doctype\s+html|html\b)/i.test(new TextDecoder('utf-8',{fatal:true}).decode(data)); }
  catch { return false; }
}

export class GameAssets {
  constructor(private db: Database, private store: () => AssetStorage = r2Storage) {}
  async prepare(input: z.infer<typeof prepareUpload>, owner: string | null) {
    const listing = await new ListingRepository(this.db).find(input.game_id, signedIn(owner), true);
    if (!listing) fail(ErrorCode.NotFound, 'Game not found.');
    const a = input.asset;
    if (a.role === 'cartridge' && a.min_players > a.max_players) fail(ErrorCode.Validation, 'Invalid player range.');
    const id = randomUUID();
    const url = await this.store().uploadUrl('staging/'+id, a.content_type, a.size_bytes);
    await this.db.query(`INSERT INTO game_uploads(id,game_id,role,mime,size_bytes,sha256,min_players,max_players)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[id,listing.id,a.role,a.content_type,a.size_bytes,input.sha256,
      a.role === 'cartridge' ? a.min_players : null, a.role === 'cartridge' ? a.max_players : null]);
    return {upload_id:id, method:'PUT', url, headers:{'Content-Type':a.content_type,'Content-Length':String(a.size_bytes)}, expires_in_seconds:900};
  }

  async complete(input: z.infer<typeof completeUpload>, owner: string | null, resourceUrl: string) {
    return this.db.transaction(async tx => {
      const listing = await new ListingRepository(tx).find(input.game_id,signedIn(owner),true,true);
      if (!listing) fail(ErrorCode.NotFound,'Game not found.');
      const {rows:[u]} = await tx.query('SELECT *, expires_at <= now() AS expired FROM game_uploads WHERE id=$1 AND game_id=$2',[input.upload_id,listing.id]);
      if (!u) fail(ErrorCode.NotFound,'Upload not found.');
      const receipt = {game_id:listing.id,upload_id:input.upload_id,role:String(u.role),sha256:String(u.sha256)};
      if (u.committed_version) return {...receipt,version:Number(u.committed_version)};
      if (u.expired) fail(ErrorCode.Validation,'Upload expired. Prepare a new upload.');
      if (listing.version !== input.expected_version) fail(ErrorCode.Conflict,'Read the game again before attaching this file.');
      const mode = u.role === 'cartridge' ? (u.max_players === 1 ? 'solo' : 'multiplayer') : listing.play_mode;
      if (u.role === 'thumbnail' && new URL(resourceUrl).protocol !== 'https:')
        fail(ErrorCode.Validation, 'Configure an HTTPS catalog origin for published thumbnails.');
      const store = this.store();
      const bytes = await store.read('staging/'+input.upload_id,Number(u.size_bytes));
      if (bytes.length !== u.size_bytes || createHash('sha256').update(bytes).digest('hex') !== u.sha256 || !matchesType(bytes,String(u.mime)))
        fail(ErrorCode.Validation,'Uploaded bytes must match declared type, size and SHA-256.');
      const key = `games/${listing.id}/${u.role}/${u.sha256}`;
      await store.put(key,String(u.mime),bytes);
      const thumbnail = u.role === 'thumbnail' ? new URL('/api/games/thumbnails/'+input.upload_id,resourceUrl).href : listing.thumbnail_url;
      await tx.query('UPDATE game_uploads SET active=false WHERE game_id=$1 AND role=$2 AND active',[listing.id,u.role]);
      await tx.query('UPDATE game_uploads SET active=true,object_key=$2,committed_version=$3 WHERE id=$1',[input.upload_id,key,listing.version+1]);
      await tx.query('UPDATE game_listings SET version=version+1,updated_at=clock_timestamp(),thumbnail_url=$2,play_mode=$3 WHERE id=$1',[listing.id,thumbnail,mode]);
      return {...receipt,version:listing.version+1};
    });
  }

  async next(players: number, exclude: string | null, excludeHash: string | null, selectedId: string | null = null) {
    const {rows:[game]} = await this.db.query(`SELECT g.id,g.title,u.object_key,u.size_bytes FROM game_listings g JOIN game_uploads u ON u.game_id=g.id
      WHERE g.status='published' AND u.active AND u.role='cartridge' AND $1 BETWEEN u.min_players AND u.max_players
      AND ($4::uuid IS NULL OR g.id = $4) AND g.id IS DISTINCT FROM $2::uuid AND u.sha256 IS DISTINCT FROM $3 ORDER BY random() LIMIT 1`,[players,exclude,excludeHash,selectedId]);
    if (!game) return null;
    const html = (await this.store().read(String(game.object_key),Number(game.size_bytes))).toString('utf8');
    return {id:game.id,name:game.title,html};
  }

  async thumbnail(id: string) {
    const {rows:[u]} = await this.db.query(`SELECT u.* FROM game_uploads u JOIN game_listings g ON g.id=u.game_id
      WHERE u.id=$1 AND u.active AND u.role='thumbnail' AND g.status='published'`,[id]);
    return u && {mime:String(u.mime),data:await this.store().read(String(u.object_key),Number(u.size_bytes))};
  }
}
