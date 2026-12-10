import { z } from "zod";
import { listingSchema, ListingStatus, type Listing, type ListingPage } from "../src/model";
import { listSchema, type ListRequest } from "../src/listing-input";
import type { PlayHistory } from "./play-history";
import { readToolData, type CallTool } from "./tool-result";

const errorSchema = z.object({ isError: z.literal(true), content: z.array(z.object({ type: z.literal("text"), text: z.string() })) });
function isMissing(result: unknown): boolean {
  const error = errorSchema.safeParse(result);
  if (!error.success) return false;
  return error.data.content.some(item => {
    try { return JSON.parse(item.text)?.code === "not_found"; }
    catch { return false; }
  });
}

export async function loadPlayedGames(call: CallTool, history: PlayHistory, raw: ListRequest): Promise<ListingPage> {
  const request = listSchema.parse(raw);
  const entries = history.list();
  const matches: Listing[] = [];
  const end = request.page * request.page_size;
  const query = (request.query ?? "").toLowerCase();
  for (let offset = 0; offset < entries.length && matches.length <= end; offset += 6) {
    const batch = await Promise.all(entries.slice(offset, offset + 6).map(async entry => {
      const result = await call("get_game", { id: entry.game_id });
      if (isMissing(result)) return null;
      const game = listingSchema.parse(readToolData(result));
      if (game.id !== entry.game_id) throw new Error("Unexpected game in history response");
      return game.status === ListingStatus.Published
        && `${game.title} ${game.description ?? ""}`.toLowerCase().includes(query) ? game : null;
    }));
    for (const game of batch) if (game) matches.push(game);
  }
  return { listings: matches.slice(end - request.page_size, end), next_page: matches.length > end ? request.page + 1 : null };
}
