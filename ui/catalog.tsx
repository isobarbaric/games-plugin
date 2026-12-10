import { useState, useSyncExternalStore } from "react";
import { CatalogStore, type CatalogSnapshot } from "./catalog-store";
import { CatalogToolbar } from "./catalog-toolbar";
import { GameCard } from "./game-card";
import { GameFeed } from "./game-feed";
import { GameDetails } from "./game-details";
enum View {
  Browse = "browse",
  Feed = "feed",
}
interface CatalogProps {
  store: CatalogStore;
}
export function Catalog({ store }: CatalogProps) {
  const state = useSyncExternalStore<CatalogSnapshot>(
    store.subscribe,
    store.getSnapshot,
  );
  const [view, setView] = useState<View>(View.Browse);
  function browse() {
    setView(View.Browse);
  }
  function feed() {
    setView(View.Feed);
  }
  function search(request: typeof state.request) {
    void store.list(request);
  }
  function open(id: string) {
    void store.openDetails(id);
  }
  function retry() {
    void store.list(state.request);
  }
  function previous() {
    void store.list({ ...state.request, page: (state.request.page ?? 1) - 1 });
  }
  function next() {
    if (state.data?.next_page)
      void store.list({ ...state.request, page: state.data.next_page });
  }
  return (
    <main>
      <CatalogToolbar request={state.request} onSearch={search} />
      <nav className="view-tabs" aria-label="Games view">
        <button aria-pressed={view === View.Browse} onClick={browse}>
          Browse
        </button>
        <button aria-pressed={view === View.Feed} onClick={feed}>
          Feed
        </button>
      </nav>
      <div className="section-heading">
        <h2>{state.request.owned_only ? "My Games" : "Browse Games"}</h2>
        <span className="meta">
          {state.data?.listings.length ?? 0} on this page
        </span>
      </div>
      {state.loading && (
        <div role="status" className="loading">
          <span>Loading games…</span>
          <div className="skeleton-grid" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} />
            ))}
          </div>
        </div>
      )}
      {state.error && (
        <div role="alert" className="empty">
          <p>{state.error}</p>
          <button onClick={retry}>Try again</button>
        </div>
      )}
      {state.data?.listings.length === 0 && (
        <div className="empty">
          <h3>No games found</h3>
          <p>Try a different search, or clear the search field and submit again.</p>
        </div>
      )}
      {state.data && (
        <>
          {state.data.listings.length > 0 &&
            (view === View.Browse ? (
              <section className="games" aria-label="Game catalog">
                {state.data.listings.map((listing) => (
                  <GameCard key={listing.id} listing={listing} onOpen={open} />
                ))}
              </section>
            ) : (
              <section className="stream" aria-label="Game feed" tabIndex={0}>
                {state.data.listings.map((listing) => (
                  <GameFeed key={listing.id} listing={listing} onOpen={open} />
                ))}
              </section>
            ))}
          <nav className="pagination" aria-label="Catalog pages">
            <button
              onClick={previous}
              disabled={(state.request.page ?? 1) === 1}
            >
              ← Previous
            </button>
            <span aria-live="polite">Page {state.request.page ?? 1}</span>
            <button onClick={next} disabled={state.data.next_page === null}>
              Next →
            </button>
          </nav>
        </>
      )}
      {(state.selected || state.detailLoading || state.detailError) && (
        <GameDetails state={state} onClose={store.closeDetails} />
      )}
    </main>
  );
}
