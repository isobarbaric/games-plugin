import { useRef, type MouseEvent, type PointerEvent } from "react";
import type { CatalogSnapshot } from "./catalog-store";
import { PlayMode } from "../src/model";
import { Artwork } from "./artwork";
interface GameDetailsProps {
  state: CatalogSnapshot;
  onClose: () => void;
  onPlay: (url: string) => void;
}
export function GameDetails({ state, onClose, onPlay }: GameDetailsProps) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const backdropPress = useRef<boolean>(false);
  function attach(element: HTMLDialogElement | null) {
    dialog.current = element;
    if (element && !element.open) element.showModal();
  }
  function close() {
    dialog.current?.close();
  }
  function outside(event: MouseEvent<HTMLDialogElement> | PointerEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false;
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom;
  }
  function startPress(event: PointerEvent<HTMLDialogElement>) {
    backdropPress.current = event.isPrimary && event.button === 0 && outside(event);
  }
  function cancelPress() {
    backdropPress.current = false;
  }
  function dismissBackdrop(event: MouseEvent<HTMLDialogElement>) {
    const startedOutside = backdropPress.current;
    backdropPress.current = false;
    if (startedOutside && outside(event)) close();
  }
  const game = state.selected;
  function playGame() {
    if (!game?.cartridge_min_players) return;
    const party = new URL("https://sidequest-party-dev.melbourneandrew.com/");
    party.searchParams.set("game", game.id);
    party.searchParams.set("minPlayers", String(game.cartridge_min_players));
    onPlay(party.href);
  }
  return (
    <dialog ref={attach} onClose={onClose} aria-labelledby="detail-title"
      onPointerDown={startPress} onPointerCancel={cancelPress} onClick={dismissBackdrop}>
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
            {state.selected.play_mode === PlayMode.Solo ? "Solo" : "Multiplayer"}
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
