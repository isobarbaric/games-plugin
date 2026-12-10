import type { Listing } from "../src/model";
import { PlayMode } from "../src/model";
import { Artwork } from "./artwork";
interface GameFeedProps {
  listing: Listing;
  onOpen: (id: string) => void;
}
export function GameFeed({ listing, onOpen }: GameFeedProps) {
  function open() {
    onOpen(listing.id);
  }
  return (
    <article className="slide">
      <Artwork
        key={listing.thumbnail_url}
        url={listing.thumbnail_url}
        title={listing.title}
      />
      <section>
        <span>
          {listing.play_mode === PlayMode.Solo ? "Solo" : "Multiplayer"}
        </span>
        <h2>{listing.title}</h2>
        <p>{listing.description}</p>
        <button className="action" onClick={open}>
          Play Game
        </button>
      </section>
    </article>
  );
}
