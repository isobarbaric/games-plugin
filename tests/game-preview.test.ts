import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { CatalogStore } from "../ui/catalog-store";
import { GameDetails } from "../ui/game-details";
import { ListingStatus, PlayMode, type Listing } from "../src/model";

vi.mock("../ui/artwork", () => ({ Artwork: () => null }));
const game: Listing = {
  id: "00000000-0000-4000-8000-000000000001", owner_id: "creator",
  title: "Cached title", description: "Cached description", thumbnail_url: null, tags: [],
  play_mode: PlayMode.Solo, status: ListingStatus.Published, version: 1,
  created_at: "2026-12-10", updated_at: "2026-12-10", cartridge_min_players: 1,
};
const result = (data: unknown) => ({ structuredContent: { data } });
function fixture() {
  const pending: Array<(value: unknown) => void> = [];
  const call = vi.fn(() => new Promise(resolve => { pending.push(resolve); }));
  const store = new CatalogStore(call);
  store.receive({}, result({ listings: [game], next_page: null }));
  function markup() {
    return renderToStaticMarkup(createElement(GameDetails, {
      state: store.getSnapshot(), onClose: store.closeDetails, onPlay: vi.fn(),
    }));
  }
  return { store, call, pending, markup };
}

test("cached details render immediately without loading copy, with Play gated until refresh", async () => {
  const { store, call, pending, markup } = fixture();
  const refreshing = store.openDetails(game.id);
  expect(store.getSnapshot().selected).toEqual(game);
  expect(markup()).toContain("Cached title");
  expect(markup()).toContain("Cached description");
  expect(markup()).not.toContain("Loading game");
  expect(markup()).toContain('disabled=""');
  expect(call).toHaveBeenCalledWith("get_game", { id: game.id });
  pending[0](result({ ...game, title: "Fresh title", version: 2 }));
  await refreshing;
  expect(markup()).toContain("Fresh title");
  expect(markup()).not.toContain('disabled=""');
});

test("failed refresh retains visible details but blocks Play; reopening retries", async () => {
  const { store, pending, markup } = fixture();
  const refreshing = store.openDetails(game.id);
  pending[0]({ isError: true });
  await refreshing;
  expect(markup()).toContain("Cached description");
  expect(markup()).toContain('role="alert"');
  expect(markup()).toContain('disabled=""');
  const retry = store.openDetails(game.id);
  pending[1](result({ ...game, cartridge_min_players: null }));
  await retry;
  expect(markup()).toContain("No playable file attached");
  expect(markup()).not.toContain("Play Game");
});

test("uncached selections still load and late responses cannot replace a newer selection", async () => {
  const { store, pending, markup } = fixture();
  const old = store.openDetails(game.id);
  const otherId = "00000000-0000-4000-8000-000000000002";
  const next = store.openDetails(otherId);
  expect(store.getSnapshot().selected).toBeNull();
  expect(markup()).toContain("Loading game");
  pending[1](result({ ...game, id: otherId, title: "Other game" }));
  await next;
  pending[0](result(game));
  await old;
  expect(store.getSnapshot().selected?.id).toBe(otherId);
});

test("dismissal during refresh cannot reopen the preview", async () => {
  const { store, pending } = fixture();
  const refreshing = store.openDetails(game.id);
  store.closeDetails();
  pending[0](result(game));
  await refreshing;
  expect(store.getSnapshot().selected).toBeNull();
  expect(store.getSnapshot().detailLoading).toBe(false);
});
