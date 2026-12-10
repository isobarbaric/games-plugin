export function GET(): Response {
  const { MCP_RESOURCE_URL, AUTH_ISSUER } = process.env;
  if (!MCP_RESOURCE_URL || !AUTH_ISSUER) return Response.json({ error: 'Authentication not configured' }, { status: 503 });
  return Response.json({ resource: MCP_RESOURCE_URL, authorization_servers: [AUTH_ISSUER], bearer_methods_supported: ['header'] },
    { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
}
