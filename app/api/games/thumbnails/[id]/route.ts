import { z } from 'zod';
import { catalogService } from '../../../../../src/catalog-runtime';

export async function GET(_request: Request, context: {params: Promise<{id:string}>}) {
  const {id} = await context.params;
  const image = z.uuid().safeParse(id).success && await catalogService().assets.thumbnail(id);
  if (!image) return new Response(null,{status:404});
  return new Response(new Uint8Array(image.data),{headers:{
    'Content-Type':image.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; sandbox",
  }});
}
