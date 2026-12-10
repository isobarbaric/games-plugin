import { ListingStatus, type Listing } from "../src/model";
import { playHistory, type PlayHistory } from "./play-history";

export function playGame(
  game: Listing | null,
  onPlay: (url: string) => void,
  history: PlayHistory = playHistory,
): void {
  if (game?.status !== ListingStatus.Published || !game.cartridge_min_players) return;
  const party = new URL("https://sidequest-party-dev.melbourneandrew.com/");
  party.searchParams.set("game", game.id);
  party.searchParams.set("minPlayers", String(game.cartridge_min_players));
  history.record(game.id);
  onPlay(party.href);
}
