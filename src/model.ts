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
export const listingSchema = metadataSchema.extend({
  id: z.uuid(), owner_id: z.string(), status: z.enum(ListingStatus), version: z.number().int().positive(),
  created_at: z.string(), updated_at: z.string(),
});
export type Listing = z.infer<typeof listingSchema>;
export type Metadata = z.infer<typeof metadataSchema>;
export interface ListingPage {
  listings: Listing[];
  next_page: number | null;
}
