import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Database } from './database';
import { ListingRepository } from './repository';
import { CatalogError, ErrorCode, ListingStatus, metadataSchema, createSchema, listSchema, updateSchema, transitionSchema, type Listing, type ListInput, type ListRequest, type ListingPage, type CreateInput, type UpdateInput, type TransitionInput, type Metadata } from './model';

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
const cursorSchema = z.object({ created_at: z.iso.datetime(), id: z.uuid(), filter: z.string() }).strict();
function filterHash(input: ListInput, owner: string | null): string {
  return createHash('sha256').update(JSON.stringify([input.query ?? '', input.owned_only, input.owned_only ? owner : null])).digest('hex');
}
export class ListingService {
  constructor(private readonly database: Database) {}
  async list(raw: ListRequest, owner: string | null): Promise<ListingPage> {
    const input = listSchema.parse(raw);
    if (input.owned_only) requireOwner(owner);
    const filter = filterHash(input, owner);
    let after: z.infer<typeof cursorSchema> | null = null;
    if (input.cursor) {
      try { after = cursorSchema.parse(JSON.parse(Buffer.from(input.cursor, 'base64url').toString())); }
      catch { throw new CatalogError(ErrorCode.Validation, 'Invalid cursor.'); }
      if (after.filter !== filter) throw new CatalogError(ErrorCode.Validation, 'Cursor belongs to a different query.');
    }
    const rows = await new ListingRepository(this.database).list(input, owner, after);
    const listings = rows.slice(0, input.limit);
    const last = listings.at(-1);
    const next_cursor = rows.length > input.limit && last
      ? Buffer.from(JSON.stringify({ created_at: last.created_at, id: last.id, filter })).toString('base64url') : null;
    return { listings, next_cursor };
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
      const saved = await repository.save(current, currentMetadata(next), next.status);
      if (!saved) throw new CatalogError(ErrorCode.Conflict, 'Listing changed; retry after reading.');
      return saved;
    });
  }
}
function currentMetadata(listing: Listing): Metadata {
  return { title: listing.title, description: listing.description, thumbnail_url: listing.thumbnail_url, tags: listing.tags, play_mode: listing.play_mode };
}
