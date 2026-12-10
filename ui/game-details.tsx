import { useRef } from "react";
import type { CatalogSnapshot } from "./catalog-store";
import { PlayMode } from "../src/model";
import { Artwork } from "./artwork";
interface GameDetailsProps {
  state: CatalogSnapshot;
  onClose: () => void;
  openLink: (url: string) => void;
}
export function GameDetails({ state, onClose, openLink }: GameDetailsProps) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  function attach(element: HTMLDialogElement | null) {
    dialog.current = element;
    if (element && !element.open) element.showModal();
  }
  function close() {
    dialog.current?.close();
  }
  const game = state.selected;
  function playGame() {
    if (!game?.cartridge_min_players) return;
    const party = new URL("https://sidequest-party-dev.melbourneandrew.com/");
    party.searchParams.set("game", game.id);
    party.searchParams.set("minPlayers", String(game.cartridge_min_players));
    openLink(party.href);
  }
  return (
    <dialog ref={attach} onClose={onClose} aria-labelledby="detail-title">
      <button className="close" onClick={close} aria-label="Close game details">
        ✕
      </button>
      <h2 id="detail-title">{state.selected?.title ?? "Game details"}</h2>
      {state.detailLoading && <p role="status">Loading game…</p>}
      {state.detailError && <p role="alert">{state.detailError}</p>}
      {state.selected && (
        <>
          <Artwork
            url={state.selected.thumbnail_url}
            title={state.selected.title}
          />
          <p className="meta">
            {state.selected.play_mode === PlayMode.Solo ? "Solo" : "Multiplayer"}{" "}
            · {state.selected.status}
          </p>
          <p className="description">
            {state.selected.description ?? "No description yet."}
          </p>
          <div className="tags">
            {state.selected.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
          {game?.status === "published" && game.cartridge_min_players ? (
            <button className="play-game" onClick={playGame}>Play Game</button>
          ) : (
            <p className="notice">{game?.status === "published" ? "No playable file attached." : "Publish this game to play it in a party."}</p>
          )}
        </>
      )}
    </dialog>
  );
}
