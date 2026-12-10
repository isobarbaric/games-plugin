import { z } from 'zod';

export enum PlayMode {
  Solo = 'solo',
  // note: multiplayer means exactly two players until the runtime contract expands
  Multiplayer = 'multiplayer',
}
export enum ListingStatus {
  Draft = 'draft',
  Published = 'published',
  Unpublished = 'unpublished',
}
export const metadataSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(20000).nullable(),
  thumbnail_url: z.url().refine(value => new URL(value).protocol === 'https:', 'Use HTTPS').nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20)
    .transform(tags => [...new Set(tags.map(tag => tag.toLowerCase()))].sort()),
  play_mode: z.enum(PlayMode),
}).strict();
export const createSchema = metadataSchema.extend({
  description: metadataSchema.shape.description.default(null),
  thumbnail_url: metadataSchema.shape.thumbnail_url.default(null),
  tags: metadataSchema.shape.tags.default([]),
  request_key: z.uuid(),
});
export const updateSchema = z.object({
  id: z.uuid(), expected_version: z.number().int().positive(),
  changes: metadataSchema.partial().refine(value => Object.keys(value).length > 0, 'Provide a change'),
}).strict();
export const transitionSchema = z.object({ id: z.uuid(), expected_version: z.number().int().positive() }).strict();
export const listSchema = z.object({
  query: z.string().trim().max(200).optional(), owned_only: z.boolean().default(false),
  cursor: z.string().max(2000).optional(), limit: z.number().int().min(1).max(100).default(20),
}).strict();
export const listingSchema = metadataSchema.extend({
  id: z.uuid(), owner_id: z.string(), status: z.enum(ListingStatus), version: z.number().int().positive(),
  created_at: z.string(), updated_at: z.string(),
});
export type Listing = z.infer<typeof listingSchema>;
export type Metadata = z.infer<typeof metadataSchema>;
export type CreateInput = z.input<typeof createSchema>;
export type ListRequest = z.input<typeof listSchema>;
export type ListInput = z.output<typeof listSchema>;
export interface ListingPage {
  listings: Listing[];
  next_cursor: string | null;
}
export type UpdateInput = z.input<typeof updateSchema>;
export type TransitionInput = z.infer<typeof transitionSchema>;
export enum ErrorCode {
  Unauthenticated = 'unauthenticated', NotFound = 'not_found', Conflict = 'conflict',
  InvalidTransition = 'invalid_transition', Validation = 'validation_error',
}
export class CatalogError extends Error {
  constructor(public readonly code: ErrorCode, message: string) { super(message); }
}
