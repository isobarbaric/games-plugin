import { useState, useSyncExternalStore } from "react";
import { CatalogStore, type CatalogSnapshot } from "./catalog-store";
import { CatalogEmpty } from "./catalog-empty";
import { CatalogFilters, CatalogToolbar } from "./catalog-toolbar";
import { GameCard } from "./game-card";
import { GameCarousel } from "./game-carousel";
import { GameDetails } from "./game-details";
interface CatalogProps {
  store: CatalogStore;
}
export function Catalog({ store }: CatalogProps) {
  const state = useSyncExternalStore<CatalogSnapshot>(
    store.subscribe,
    store.getSnapshot,
  );
  const [partyUrl, setPartyUrl] = useState<string | null>(null);
  function play(url: string) {
    if (window.parent === window) {
      store.openLink(url);
      return;
    }
    store.closeDetails();
    setPartyUrl(url);
  }
  if (partyUrl) {
    return (
      <main className="party-view">
        <nav aria-label="Game navigation">
          <button onClick={() => setPartyUrl(null)}>← Back to games</button>
        </nav>
        <iframe title="Sidequest Party" src={partyUrl} allow="clipboard-write" />
      </main>
    );
  }
  function search(request: typeof state.request) {
    void store.list(request);
  }
  function open(id: string) {
    void store.openDetails(id);
  }
  function signIn() {
    if (state.signInUrl) store.openLink(state.signInUrl);
  }
  function reset() {
    search({});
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
      {state.exploreListings && state.exploreListings.length > 0 && (
        <GameCarousel listings={state.exploreListings} onOpen={open} />
      )}
      <h2 className="section-heading">Browse games</h2>
      <CatalogFilters request={state.request} onSearch={search} />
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
        <div role={state.signInUrl ? "status" : "alert"} className="empty">
          <p>{state.error}</p>
          {state.signInUrl ? (
            <button onClick={signIn}>Continue with Google</button>
          ) : <button onClick={retry}>Try again</button>}
        </div>
      )}
      {state.data?.listings.length === 0 && (
        <CatalogEmpty request={state.request} onReset={reset} />
      )}
      {state.data && (
        <>
          <section className="games" aria-label="Game catalog">
            {state.data.listings.map((listing) => (
              <GameCard key={listing.id} listing={listing} onOpen={open} />
            ))}
          </section>
          {((state.request.page ?? 1) > 1 || state.data.next_page !== null) && (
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
          )}
        </>
      )}
      {(state.selected || state.detailLoading || state.detailError) && (
        <GameDetails onPlay={play} state={state} onClose={store.closeDetails} />
      )}
    </main>
  );
}
