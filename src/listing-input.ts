import { z } from 'zod';
import { metadataSchema } from './model';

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
  page: z.number().int().positive().default(1),
  page_size: z.number().int().min(1).max(100).default(20),
}).strict();

export type CreateInput = z.input<typeof createSchema>;
export type ListRequest = z.input<typeof listSchema>;
export type ListInput = z.output<typeof listSchema>;
export type UpdateInput = z.input<typeof updateSchema>;
export type TransitionInput = z.input<typeof transitionSchema>;
