import { z } from 'zod';
import type { ListInput } from './listing-input';
import type { Connection } from './database';
import { listingSchema, type Listing, type Metadata, ListingStatus } from './model';

// Authenticated owner IDs are encoded issuer/subject pairs. This ID is reserved for open catalogs.
export const sharedCatalogOwner = "sidequest-shared";

function decode(row: Record<string, unknown>): Listing {
  return listingSchema.parse({ ...row,
    created_at: (row.created_at instanceof Date ? row.created_at : new Date(String(row.created_at))).toISOString(),
    updated_at: (row.updated_at instanceof Date ? row.updated_at : new Date(String(row.updated_at))).toISOString(),
  });
}
const createRequestSchema = z.object({
  owner_id: z.string(), request_key: z.uuid(), input_hash: z.string(), listing_id: z.uuid(),
}).strict();
type CreateRequestRecord = z.infer<typeof createRequestSchema>;

export class ListingRepository {
  constructor(private readonly connection: Connection) {}
  async find(id: string, owner: string | null, owned = false, lock = false): Promise<Listing | null> {
    const visibility = owned ? 'owner_id = $2' : "(owner_id = $2 OR status = 'published')";
    const result = await this.connection.query(`SELECT game_listings.*, (SELECT min_players FROM game_uploads
      WHERE game_id = game_listings.id AND active AND role = 'cartridge') AS cartridge_min_players
      FROM game_listings WHERE id = $1 AND (${visibility} OR $3::boolean)${lock ? ' FOR UPDATE' : ''}`, [id, owner, owner === sharedCatalogOwner]);
    return result.rows[0] ? decode(result.rows[0]) : null;
  }
  async list(input: ListInput, owner: string | null): Promise<Listing[]> {
    const result = await this.connection.query(`SELECT * FROM game_listings
      WHERE ($1::boolean AND (owner_id = $2 OR $6::boolean) OR NOT $1::boolean AND status = 'published')
      AND ($3::text = '' OR strpos(lower(title || ' ' || coalesce(description, '')), lower($3)) > 0)
      ORDER BY created_at DESC, id DESC LIMIT $4 OFFSET $5`,
      [input.owned_only, owner, input.query ?? '', input.page_size + 1, (input.page - 1) * input.page_size, owner === sharedCatalogOwner]);
    return result.rows.map(decode);
  }
  async insert(id: string, owner: string, data: Metadata): Promise<Listing> {
    const result = await this.connection.query(`INSERT INTO game_listings
      (id, owner_id, title, description, thumbnail_url, tags, play_mode) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [id, owner, data.title, data.description, data.thumbnail_url, data.tags, data.play_mode]);
    return decode(result.rows[0]);
  }
  async save(listing: Listing, data: Metadata, status: ListingStatus): Promise<Listing | null> {
    const result = await this.connection.query(`UPDATE game_listings SET title=$1, description=$2, thumbnail_url=$3,
      tags=$4, play_mode=$5, status=$6, version=version+1, updated_at=clock_timestamp()
      WHERE id=$7 AND owner_id=$8 AND version=$9 RETURNING *`,
      [data.title, data.description, data.thumbnail_url, data.tags, data.play_mode, status, listing.id, listing.owner_id, listing.version]);
    return result.rows[0] ? decode(result.rows[0]) : null;
  }
  async lockCreateRequest(owner: string, key: string): Promise<void> {
    await this.connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify([owner, key])]);
  }
  async findCreateRequest(owner: string, key: string): Promise<CreateRequestRecord | null> {
    const result = await this.connection.query('SELECT * FROM listing_create_requests WHERE owner_id=$1 AND request_key=$2', [owner, key]);
    return result.rows[0] ? createRequestSchema.parse(result.rows[0]) : null;
  }
  async recordCreateRequest(owner: string, key: string, hash: string, id: string): Promise<void> {
    await this.connection.query('INSERT INTO listing_create_requests VALUES ($1,$2,$3,$4)', [owner, key, hash, id]);
  }
}
