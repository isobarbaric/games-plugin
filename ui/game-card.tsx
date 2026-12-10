import type { Listing } from "../src/model";
import { PlayMode } from "../src/model";
import { Artwork } from "./artwork";
interface GameCardProps {
  listing: Listing;
  onOpen: (id: string) => void;
}
export function GameCard({ listing, onOpen }: GameCardProps) {
  function open() {
    onOpen(listing.id);
  }
  return (
    <button className="game-card" onClick={open}>
      <Artwork
        key={listing.thumbnail_url}
        url={listing.thumbnail_url}
        title={listing.title}
      />
      <strong>{listing.title}</strong>
      <span className="meta">
        {listing.play_mode === PlayMode.Solo ? "Solo" : "Multiplayer"}
        {listing.tags.length > 0 &&
          ` · ${listing.tags.slice(0, 2).join(" · ")}`}
      </span>
    </button>
  );
}
