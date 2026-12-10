import { createMcpHandler } from 'mcp-handler';
import { z } from 'zod';
import type { ListingService } from './service';
import { createSchema, updateSchema, transitionSchema, listSchema } from './listing-input';
import { toolResult } from './mcp-result';
import { catalogIcons, catalogUiMeta, registerCatalogUi } from './catalog-ui';

export function createCatalogHandler(service: ListingService, owner: string | null, resourceUrl: string) {
  return createMcpHandler(server => {
    registerCatalogUi(server);
    const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    server.registerTool('list_game_listings', { title: 'Games', icons: catalogIcons, _meta: catalogUiMeta, description: 'Browse published listings, or your own listings with owned_only. Search either using query.', inputSchema: listSchema, annotations: read },
      input => toolResult(() => service.list(input, owner), resourceUrl));
    server.registerTool('get_game_listing', { description: 'Read a published listing or one you own.', inputSchema: z.object({ id: z.uuid() }).strict(), annotations: read },
      input => toolResult(() => service.get(input.id, owner), resourceUrl));
    server.registerTool('create_game_listing', { description: 'Create a private game listing draft. Reuse request_key when retrying the same creation. Multiplayer means exactly two players.', inputSchema: createSchema, annotations: write },
      input => toolResult(() => service.create(input, owner), resourceUrl));
    server.registerTool('update_game_listing', { description: 'Edit owned listing metadata. Published edits are immediate. Omitted fields remain unchanged; null clears nullable fields.', inputSchema: updateSchema, annotations: write },
      input => toolResult(() => service.update(input, owner), resourceUrl));
    server.registerTool('publish_game_listing', { description: 'Make an owned listing visible in the catalog. Publishes metadata, not executable game code.', inputSchema: transitionSchema, annotations: write },
      input => toolResult(() => service.publish(input, owner), resourceUrl));
    server.registerTool('unpublish_game_listing', { description: 'Remove an owned listing from discovery without deleting it or affecting game sessions.', inputSchema: transitionSchema, annotations: { ...write, destructiveHint: true } },
      input => toolResult(() => service.unpublish(input, owner), resourceUrl));
  }, { serverInfo: { name: 'games-catalog', version: '0.2.0' } });
}
