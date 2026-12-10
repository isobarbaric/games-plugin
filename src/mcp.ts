import { createMcpHandler } from 'mcp-handler';
import { z } from 'zod';
import { prepareUpload, completeUpload } from './game-assets';
import type { ListingService } from './service';
import { createSchema, updateSchema, transitionSchema, listSchema } from './listing-input';
import { toolResult } from './mcp-result';
import { catalogIcons, catalogUiMeta, registerCatalogUi } from './catalog-ui';

export function createCatalogHandler(service: ListingService, owner: string | null, resourceUrl: string) {
  return createMcpHandler(server => {
    registerCatalogUi(server, new URL(resourceUrl).origin);
    const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    server.registerTool('list_games', { title: 'Sidequest', icons: catalogIcons, _meta: catalogUiMeta, description: 'Browse published listings, or all editable listings (including drafts) with owned_only. Search either using query.', inputSchema: listSchema, annotations: read },
      input => toolResult(() => service.list(input, owner), resourceUrl));
    server.registerTool('get_game', { description: 'Read a published or editable listing.', inputSchema: z.object({ id: z.uuid() }).strict(), annotations: read },
      input => toolResult(() => service.get(input.id, owner), resourceUrl));
    server.registerTool('create_game', { description: 'Create a game listing draft. Reuse request_key when retrying the same creation.', inputSchema: createSchema, annotations: write },
      input => toolResult(() => service.create(input, owner), resourceUrl));
    server.registerTool('update_game', { description: 'Edit listing metadata. Published edits are immediate. Omitted fields remain unchanged; null clears nullable fields.', inputSchema: updateSchema, annotations: write },
      input => toolResult(() => service.update(input, owner), resourceUrl));
    server.registerTool('prepare_game_upload', { description: 'Prepare a private R2 PUT for an editable game. Declare raw file byte length and lowercase hex SHA-256. Supply player bounds for HTML. Upload unmodified bytes with the returned headers, then complete_game_upload.', inputSchema: prepareUpload, annotations: { ...write, idempotentHint: false } },
      input => toolResult(() => service.assets.prepare(input, owner), resourceUrl));
    server.registerTool('complete_game_upload', { description: 'Verify and attach the staged file to an editable game. Use the current listing version. Retrying the same upload returns its original receipt. Published replacements are immediate.', inputSchema: completeUpload, annotations: { ...write, destructiveHint: true } },
      input => toolResult(() => service.assets.complete(input, owner, resourceUrl), resourceUrl));
    server.registerTool('publish_game', { description: 'Make an editable listing visible in the catalog. An attached cartridge becomes eligible for party play.', inputSchema: transitionSchema, annotations: write },
      input => toolResult(() => service.publish(input, owner), resourceUrl));
    server.registerTool('unpublish_game', { description: 'Remove an editable listing from discovery without deleting it or affecting game sessions.', inputSchema: transitionSchema, annotations: { ...write, destructiveHint: true } },
      input => toolResult(() => service.unpublish(input, owner), resourceUrl));
  }, { serverInfo: { name: 'sidequest', version: '0.2.0' } });
}
