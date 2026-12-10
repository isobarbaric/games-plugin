export const expectedTools = [
  'list_games', 'get_game', 'create_game',
  'prepare_game_upload', 'complete_game_upload', 'update_game', 'publish_game', 'unpublish_game',
];

export function validateEndpoint(endpoint: string): URL {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) {
    throw new Error('Supply the HTTPS MCP endpoint without credentials, query parameters, or a fragment.');
  }
  return url;
}
