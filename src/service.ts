import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AssetStorage } from './r2';
import { GameAssets } from './game-assets';
import type { Database } from './database';
import { ListingRepository } from './repository';
import { CatalogError, ErrorCode } from './catalog-error';
import { ListingStatus, metadataSchema, type Listing, type ListingPage, type Metadata } from './model';
import {
  createSchema, listSchema, updateSchema, transitionSchema,
  type ListRequest, type CreateInput, type UpdateInput, type TransitionInput,
} from './listing-input';

function requireOwner(owner: string | null): string {
  if (!owner) throw new CatalogError(ErrorCode.Unauthenticated, 'Sign in to access your listings.');
  return owner;
}
function requireListing(listing: Listing | null): Listing {
  if (!listing) throw new CatalogError(ErrorCode.NotFound, 'Listing not found.');
  return listing;
}
function validatePublished(listing: { status: ListingStatus; description: string | null }): void {
  if (listing.status === ListingStatus.Published && !listing.description) {
    throw new CatalogError(ErrorCode.Validation, 'A description is required to publish.');
  }
}
export class ListingService {
  readonly assets: GameAssets;
  constructor(private readonly database: Database, storage?: () => AssetStorage) { this.assets = new GameAssets(database, storage); }
  async list(raw: ListRequest, owner: string | null): Promise<ListingPage> {
    const input = listSchema.parse(raw);
    if (input.owned_only) requireOwner(owner);
    const rows = await new ListingRepository(this.database).list(input, owner);
    return {
      listings: rows.slice(0, input.page_size),
      next_page: rows.length > input.page_size ? input.page + 1 : null,
    };
  }
  async get(id: string, owner: string | null): Promise<Listing> {
    return requireListing(await new ListingRepository(this.database).find(z.uuid().parse(id), owner));
  }
  async create(raw: CreateInput, identity: string | null): Promise<Listing> {
    const owner = requireOwner(identity);
    const input = createSchema.parse(raw);
    const metadata = metadataSchema.parse({ title: input.title, description: input.description,
      thumbnail_url: input.thumbnail_url, tags: input.tags, play_mode: input.play_mode });
    const hash = createHash('sha256').update(JSON.stringify(metadata)).digest('hex');
    return this.database.transaction(async connection => {
      const repository = new ListingRepository(connection);
      await repository.lockCreateRequest(owner, input.request_key);
      const prior = await repository.findCreateRequest(owner, input.request_key);
      if (prior) {
        if (prior.input_hash !== hash) throw new CatalogError(ErrorCode.Conflict, 'Request key already used with different input.');
        return requireListing(await repository.find(prior.listing_id, owner, true));
      }
      const listing = await repository.insert(randomUUID(), owner, metadata);
      await repository.recordCreateRequest(owner, input.request_key, hash, listing.id);
      return listing;
    });
  }
  async update(raw: UpdateInput, identity: string | null): Promise<Listing> {
    const input = updateSchema.parse(raw);
    return this.mutate(input.id, input.expected_version, identity, current => {
      const metadata = metadataSchema.parse({ ...currentMetadata(current), ...input.changes });
      validatePublished({ ...metadata, status: current.status });
      return { ...current, ...metadata };
    });
  }
  async publish(raw: TransitionInput, identity: string | null): Promise<Listing> {
    const input = transitionSchema.parse(raw);
    return this.mutate(input.id, input.expected_version, identity, current => {
      const next = { ...current, status: ListingStatus.Published };
      validatePublished(next);
      return next;
    });
  }
  async unpublish(raw: TransitionInput, identity: string | null): Promise<Listing> {
    const input = transitionSchema.parse(raw);
    return this.mutate(input.id, input.expected_version, identity, current => {
      if (current.status === ListingStatus.Draft) throw new CatalogError(ErrorCode.InvalidTransition, 'A draft has not been published.');
      return { ...current, status: ListingStatus.Unpublished };
    });
  }
  private async mutate(id: string, version: number, identity: string | null, change: (listing: Listing) => Listing): Promise<Listing> {
    const owner = requireOwner(identity);
    return this.database.transaction(async connection => {
      const repository = new ListingRepository(connection);
      const current = requireListing(await repository.find(id, owner, true, true));
      const next = change(current);
      const unchanged = JSON.stringify(currentMetadata(current)) === JSON.stringify(currentMetadata(next)) && current.status === next.status;
      // note: retries may observe their already-applied result without advancing the version
      if (unchanged) return current;
      if (current.version !== version) throw new CatalogError(ErrorCode.Conflict, 'Listing changed; read it again before editing.');
      if (next.play_mode !== current.play_mode) {
        const { rows } = await connection.query("SELECT id FROM game_uploads WHERE game_id=$1 AND role='cartridge' AND active", [id]);
        if (rows.length) throw new CatalogError(ErrorCode.Validation, 'Upload a cartridge with the new player range to change the play mode.');
      }
      if (next.thumbnail_url !== current.thumbnail_url)
        await connection.query("UPDATE game_uploads SET active=false WHERE game_id=$1 AND role='thumbnail' AND active", [id]);
      const saved = await repository.save(current, currentMetadata(next), next.status);
      if (!saved) throw new CatalogError(ErrorCode.Conflict, 'Listing changed; retry after reading.');
      return saved;
    });
  }
}
function currentMetadata(listing: Listing): Metadata {
  return { title: listing.title, description: listing.description, thumbnail_url: listing.thumbnail_url, tags: listing.tags, play_mode: listing.play_mode };
}
