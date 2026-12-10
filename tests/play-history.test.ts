import { expect, test, vi } from "vitest";
import { PlayHistory } from "../ui/play-history";
import { playGame } from "../ui/play-game";
import { ListingStatus, PlayMode, type Listing } from "../src/model";

function storage() {
  const entries = new Map<string, string>();
  return {
    entries,
    get length() { return entries.size; },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
}
const game: Listing = {
  id: "00000000-0000-4000-8000-000000000001", owner_id: "creator",
  title: "Game", description: "Play", thumbnail_url: null, tags: [],
  play_mode: PlayMode.Solo, status: ListingStatus.Published, version: 1,
  created_at: "2026-12-10", updated_at: "2026-12-10", cartridge_min_players: 1,
};

test("reopening preserves first play; replay updates one record and tolerates a clock moving back", () => {
  const local = storage();
  const first = new Date("2026-12-10T10:00:00Z");
  const later = new Date("2026-12-10T11:00:00Z");
  new PlayHistory(() => local).record(game.id, first);
  const reopened = new PlayHistory(() => local);
  reopened.record(game.id, later);
  reopened.record(game.id, first);
  expect(local.entries.size).toBe(1);
  expect(reopened.get(game.id)).toEqual({ game_id: game.id,
    first_played_at: first.toISOString(), last_played_at: later.toISOString() });
  expect(new PlayHistory(storage).get(game.id)).toBeNull();
});

test("separate views recording different games do not replace each other's history", () => {
  const local = storage();
  const other = "00000000-0000-4000-8000-000000000002";
  new PlayHistory(() => local).record(game.id);
  new PlayHistory(() => local).record(other);
  expect(new PlayHistory(() => local).get(game.id)?.game_id).toBe(game.id);
  expect(new PlayHistory(() => local).get(other)?.game_id).toBe(other);
});

test("malformed or mismatched local entries recover without trusting them", () => {
  const local = storage();
  const history = new PlayHistory(() => local);
  history.record(game.id);
  const key = [...local.entries.keys()][0];
  for (const raw of ["not json", JSON.stringify({game_id: "wrong"}), JSON.stringify({
    game_id: game.id, first_played_at: "2030-01-01T00:00:00.000Z", last_played_at: "2020-01-01T00:00:00.000Z",
  })]) {
    local.setItem(key, raw);
    expect(history.get(game.id)).toBeNull();
    expect(history.record(game.id)).toBe(true);
    expect(history.get(game.id)?.game_id).toBe(game.id);
  }
});

test("choosing Play saves before launching; opening details alone saves nothing", () => {
  const local = storage();
  const history = new PlayHistory(() => local);
  expect(history.get(game.id)).toBeNull();
  const launch = vi.fn((url: string) => {
    expect(history.get(game.id)?.game_id).toBe(game.id);
    expect(new URL(url).searchParams.get("game")).toBe(game.id);
    expect(new URL(url).searchParams.get("minPlayers")).toBe("1");
  });
  playGame(game, launch, history);
  expect(launch).toHaveBeenCalledOnce();
  playGame(null, launch, history);
  playGame({ ...game, status: ListingStatus.Draft }, launch, history);
  playGame({ ...game, cartridge_min_players: null }, launch, history);
  expect(launch).toHaveBeenCalledOnce();
});

test("unavailable or full local storage never prevents launching", () => {
  const launch = vi.fn();
  playGame(game, launch, new PlayHistory(() => { throw new Error("Storage blocked"); }));
  playGame(game, launch, new PlayHistory(() => ({
    length: 0, key: () => null,
    getItem: () => null,
    setItem: () => { throw new Error("Quota exceeded"); },
  })));
  expect(launch).toHaveBeenCalledTimes(2);
});
