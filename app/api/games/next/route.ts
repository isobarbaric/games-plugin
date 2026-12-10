import { z } from 'zod';
import { catalogService } from '../../../../src/catalog-runtime';

const selection = z.object({
  players: z.coerce.number().int().min(1).max(4),
  game: z.uuid().optional(),
  exclude: z.uuid().optional(),
  exclude_sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict();

export async function GET(request: Request) {
  const parsed = selection.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({error:'Invalid game selection.'},{status:400});
  const {players,exclude,exclude_sha256} = parsed.data;
  const game = await catalogService().assets.next(players,exclude ?? null,exclude_sha256 ?? null,parsed.data.game ?? null);
  return Response.json(game ?? {error:'No other compatible game.'},{
    status: game ? 200 : 404, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'},
  });
}
