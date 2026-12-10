export async function fetchNextGame(origin, players, currentGame, selectedId, request = fetch) {
  if (!origin) throw new Error("Catalog is not configured.");
  const url = new URL("/api/games/next", origin);
  url.searchParams.set("players", String(players));
  if (selectedId) url.searchParams.set("game", selectedId);
  if (currentGame?.catalogId) url.searchParams.set("exclude", currentGame.catalogId);
  if (currentGame?.htmlSha256) url.searchParams.set("exclude_sha256", currentGame.htmlSha256);
  const response = await request(url.href, { redirect: "manual", signal: AbortSignal.timeout(8000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Catalog unavailable.");
  const game = await response.json();
  if (typeof game?.id !== "string" || typeof game.html !== "string" || typeof game.name !== "string")
    throw new Error("Invalid cartridge.");
  if (selectedId && game.id !== selectedId) throw new Error("Catalog returned another game.");
  return game;
}
