import { useRef, useState } from "react";
import type { Listing } from "../src/model";
import { Artwork } from "./artwork";

export function GameCarousel({ listings, onOpen }: { listings: Listing[]; onOpen: (id: string) => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  function move(offset: number) {
    const el = rail.current;
    if (el) el.scrollTo({ left: (index + offset) * el.clientWidth });
  }

  return (
    <section className="carousel" aria-label="Explore games" aria-roledescription="carousel">
      <div className="carousel-heading">
        <h2>Explore games</h2>
        {listings.length > 1 && <div className="carousel-controls">
          <span aria-live="polite">{index + 1} / {listings.length}</span>
          <button aria-label="Previous game" disabled={index === 0} onClick={() => move(-1)}>←</button>
          <button aria-label="Next game" disabled={index >= listings.length - 1} onClick={() => move(1)}>→</button>
        </div>}
      </div>
      <div className="carousel-rail" ref={rail} tabIndex={0} role="group" aria-label="Game slides"
        onScroll={event => {
          const el = event.currentTarget;
          if (el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        onKeyDown={event => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            move(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}>
        {listings.map((game, i) => (
          <article className="carousel-slide" key={game.id} inert={i !== index}>
            <Artwork url={game.thumbnail_url} title={game.title} />
            <div className="carousel-copy">
              <h3>{game.title}</h3>
              {game.description && <p>{game.description}</p>}
              <button onClick={() => onOpen(game.id)}>View game</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
