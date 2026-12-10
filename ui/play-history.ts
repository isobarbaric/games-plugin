import { z } from "zod";

const entrySchema = z.object({
  game_id: z.uuid(),
  first_played_at: z.iso.datetime(),
  last_played_at: z.iso.datetime(),
}).strict().refine(entry => entry.first_played_at <= entry.last_played_at);
export type PlayedGame = z.infer<typeof entrySchema>;
const prefix = "sidequest:play-history:v1:";

interface HistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class PlayHistory {
  constructor(private readonly storage: () => HistoryStorage) {}

  get(gameId: string): PlayedGame | null {
    try {
      const raw = this.storage().getItem(prefix + gameId);
      if (!raw) return null;
      const entry = entrySchema.safeParse(JSON.parse(raw));
      return entry.success && entry.data.game_id === gameId ? entry.data : null;
    } catch {
      return null;
    }
  }

  record(gameId: string, now = new Date()): boolean {
    try {
      const timestamp = now.toISOString();
      const previous = this.get(gameId);
      const entry = entrySchema.parse({
        game_id: gameId,
        first_played_at: previous?.first_played_at ?? timestamp,
        last_played_at: previous && previous.last_played_at > timestamp
          ? previous.last_played_at : timestamp,
      });
      this.storage().setItem(prefix + gameId, JSON.stringify(entry));
      return true;
    } catch {
      // Local history is optional; blocked or full storage must not prevent play.
      return false;
    }
  }
}

export const playHistory = new PlayHistory(() => window.localStorage);
