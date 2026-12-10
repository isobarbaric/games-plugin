import { z } from 'zod';
import { CatalogError, ErrorCode } from './catalog-error';

export async function toolResult<T>(work: () => Promise<T>, resourceUrl: string) {
  try {
    const value = await work();
    return { content: [{ type: 'text' as const, text: JSON.stringify(value) }], structuredContent: { data: value } };
  } catch (error) {
    if (error instanceof CatalogError || error instanceof z.ZodError) {
      const code = error instanceof CatalogError ? error.code : ErrorCode.Validation;
      const message = error instanceof CatalogError ? error.message : 'Invalid listing input.';
      const auth = code === ErrorCode.Unauthenticated
        ? { 'sidequest/sign-in': new URL('/creator/sign-in', process.env.CREATOR_PORTAL_ORIGIN || resourceUrl).href, 'mcp/www_authenticate': [`Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource', resourceUrl)}"`] } : {};
      return { isError: true, content: [{ type: 'text' as const, text: JSON.stringify({ code, message }) }], _meta: auth };
    }
    // note: database errors can contain private row values and must not reach tool output
    console.error('Catalog operation failed', error instanceof Error ? error.name : 'UnknownError');
    return { isError: true, content: [{ type: 'text' as const, text: '{"code":"internal_error","message":"Catalog operation failed."}' }] };
  }
}
