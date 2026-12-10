import { createMcpHandler } from 'mcp-handler';
import { z } from 'zod';
import type { ListingService } from './service';
import { CatalogError, ErrorCode, createSchema, updateSchema, transitionSchema, listSchema, type Listing, type ListingPage } from './model';

export function createCatalogHandler(service: ListingService, owner: string | null, resourceUrl: string) {
  return createMcpHandler(server => {
    async function result<T extends Listing | ListingPage>(work: () => Promise<T>) {
      try {
        const value = await work();
        return { content: [{ type: 'text' as const, text: JSON.stringify(value) }], structuredContent: { data: value } };
      } catch (error) {
        if (error instanceof CatalogError || error instanceof z.ZodError) {
          const code = error instanceof CatalogError ? error.code : ErrorCode.Validation;
          const message = error instanceof CatalogError ? error.message : 'Invalid listing input.';
          const auth = code === ErrorCode.Unauthenticated
            ? { 'mcp/www_authenticate': [`Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource', resourceUrl)}"`] } : {};
          return { isError: true, content: [{ type: 'text' as const, text: JSON.stringify({ code, message }) }], _meta: auth };
        }
        // note: database errors can contain private row values and must not reach tool output
        console.error('Catalog operation failed', error instanceof Error ? error.name : 'UnknownError');
        return { isError: true, content: [{ type: 'text' as const, text: '{"code":"internal_error","message":"Catalog operation failed."}' }] };
      }
    }
    const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    server.registerTool('list_game_listings', { description: 'Browse published listings, or your own listings with owned_only. Search either using query.', inputSchema: listSchema, annotations: read },
      input => result(() => service.list(input, owner)));
    server.registerTool('get_game_listing', { description: 'Read a published listing or one you own.', inputSchema: z.object({ id: z.uuid() }).strict(), annotations: read },
      input => result(() => service.get(input.id, owner)));
    server.registerTool('create_game_listing', { description: 'Create a private game listing draft. Reuse request_key when retrying the same creation. Multiplayer means exactly two players.', inputSchema: createSchema, annotations: write },
      input => result(() => service.create(input, owner)));
    server.registerTool('update_game_listing', { description: 'Edit owned listing metadata. Published edits are immediate. Omitted fields remain unchanged; null clears nullable fields.', inputSchema: updateSchema, annotations: write },
      input => result(() => service.update(input, owner)));
    server.registerTool('publish_game_listing', { description: 'Make an owned listing visible in the catalog. Publishes metadata, not executable game code.', inputSchema: transitionSchema, annotations: write },
      input => result(() => service.publish(input, owner)));
    server.registerTool('unpublish_game_listing', { description: 'Remove an owned listing from discovery without deleting it or affecting game sessions.', inputSchema: transitionSchema, annotations: { ...write, destructiveHint: true } },
      input => result(() => service.unpublish(input, owner)));
  }, { serverInfo: { name: 'games-catalog', version: '0.1.0' } });
}
