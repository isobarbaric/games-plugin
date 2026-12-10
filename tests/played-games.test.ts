import { expect, test, vi } from "vitest";
import { PlayHistory } from "../ui/play-history";
import { loadPlayedGames } from "../ui/played-games";
import { CatalogStore } from "../ui/catalog-store";
import { CatalogView } from "../ui/catalog-view";
import { ListingStatus, PlayMode, type Listing } from "../src/model";

function fixture() {
  const entries = new Map<string, string>();
  const history = new PlayHistory(() => ({
    get length() { return entries.size; },
    key: index => [...entries.keys()][index] ?? null,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, value); },
  }));
  const games = Array.from({ length: 9 }, (_, index): Listing => ({
    id: `00000000-0000-4000-8000-00000000000${index + 1}`, owner_id: "other",
    title: `Game ${index + 1}`, description: "Play", thumbnail_url: null, tags: [],
    play_mode: PlayMode.Solo, status: ListingStatus.Published, version: 1,
    created_at: "2026-12-10", updated_at: "2026-12-10", cartridge_min_players: 1,
  }));
  const call = vi.fn(async (name: string, args: Record<string, unknown>) => ({ structuredContent: { data:
    name === "list_games" ? { listings: games, next_page: null } : games.find(game => game.id === args.id),
  } }));
  return { history, games, call };
}

test("My Games contains only local IDs in latest-play order; replay keeps one row", async () => {
  const { history, games, call } = fixture();
  expect(await loadPlayedGames(call, history, {})).toEqual({ listings: [], next_page: null });
  expect(call).not.toHaveBeenCalled();
  history.record(games[0].id, new Date("2026-12-10T10:00:00Z"));
  history.record(games[1].id, new Date("2026-12-10T11:00:00Z"));
  history.record(games[0].id, new Date("2026-12-10T12:00:00Z"));
  const result = await loadPlayedGames(call, history, {});
  expect(result.listings.map(game => game.id)).toEqual([games[0].id, games[1].id]);
  expect(call.mock.calls.every(([name]) => name === "get_game")).toBe(true);
  expect((await loadPlayedGames(call, history, { query: "game 2" })).listings).toEqual([games[1]]);
});

test("local pagination fills pages after skipping unpublished and deleted games", async () => {
  const { history, games, call } = fixture();
  for (const [index, game] of games.entries()) history.record(game.id, new Date(`2026-12-10T1${index}:00:00Z`));
  games[8].status = ListingStatus.Unpublished;
  const missingId = games[7].id;
  const read = async (name: string, args: Record<string, unknown>) => args.id === missingId
    ? { isError: true, content: [{ type: "text", text: '{"code":"not_found"}' }] } : call(name, args);
  const first = await loadPlayedGames(read, history, { page_size: 2 });
  expect(first.listings.map(game => game.id)).toEqual([games[6].id, games[5].id]);
  expect(first.next_page).toBe(2);
  const last = await loadPlayedGames(read, history, { page_size: 2, page: 4 });
  expect(last.listings).toEqual([games[0]]);
  expect(last.next_page).toBeNull();
  expect(history.list()).toHaveLength(9);
});

test("transient reads fail visibly instead of silently dropping played games", async () => {
  const { history, games } = fixture();
  history.record(games[0].id);
  await expect(loadPlayedGames(async () => ({ isError: true }), history, {})).rejects.toThrow();
  await expect(loadPlayedGames(async () => { throw new Error("Offline"); }, history, {})).rejects.toThrow("Offline");
});

test("switching to Discover supersedes a slow My Games response and preserves Explore", async () => {
  const { history, games, call } = fixture();
  history.record(games[0].id);
  let finish: (value: unknown) => void = () => {};
  const read = (name: string, args: Record<string, unknown>): Promise<unknown> => name === "get_game"
    ? new Promise(resolve => { finish = resolve; }) : call(name, args);
  const store = new CatalogStore(read, () => {}, history);
  await store.list({});
  const loading = store.list({}, CatalogView.Played);
  expect(store.getSnapshot().exploreListings).toEqual(games);
  expect(store.getSnapshot().view).toBe(CatalogView.Played);
  await store.list({});
  finish({ structuredContent: { data: games[0] } });
  await loading;
  expect(store.getSnapshot().view).toBe(CatalogView.Discover);
  expect(store.getSnapshot().data?.listings).toEqual(games);
});

test("My Games reload rereads local history without sending owned_only to the server", async () => {
  const { history, games, call } = fixture();
  const store = new CatalogStore(call, () => {}, history);
  await store.list({});
  await store.list({}, CatalogView.Played);
  expect(store.getSnapshot().data?.listings).toEqual([]);
  history.record(games[0].id);
  await store.list(store.getSnapshot().request, store.getSnapshot().view);
  expect(store.getSnapshot().data?.listings).toEqual([games[0]]);
  expect(call.mock.calls.some(([, args]) => args.owned_only === true)).toBe(false);
});
