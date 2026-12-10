export const expectedTools = [
  'list_game_listings', 'get_game_listing', 'create_game_listing',
  'update_game_listing', 'publish_game_listing', 'unpublish_game_listing',
];

export function validateEndpoint(endpoint: string): URL {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) {
    throw new Error('Supply the HTTPS MCP endpoint without credentials, query parameters, or a fragment.');
  }
  return url;
}
