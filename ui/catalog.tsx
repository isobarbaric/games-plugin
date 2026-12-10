import { useState, useSyncExternalStore } from "react";
import { CatalogStore, type CatalogSnapshot } from "./catalog-store";
import { CatalogEmpty } from "./catalog-empty";
import { CatalogLoading } from "./catalog-loading";
import { CatalogToolbar } from "./catalog-toolbar";
import { CatalogFilters } from "./catalog-filters";
import { CatalogView } from "./catalog-view";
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
          <button onClick={back}>← Back to games</button>
        </nav>
        <iframe title="Sidequest Party" src={partyUrl} allow="clipboard-write" />
      </main>
    );
  }
  function search(request: typeof state.request) {
    void store.list(request, state.view);
  }
  function open(id: string) {
    void store.openDetails(id);
  }
  function signIn() {
    if (state.signInUrl) store.openLink(state.signInUrl);
  }
  function reset() {
    if (state.request.query) search({ ...state.request, query: "", page: 1 });
    else discover();
  }
  function discover() {
    void store.list({ ...state.request, owned_only: false, page: 1 });
  }
  function played() {
    void store.list({ ...state.request, owned_only: false, page: 1 }, CatalogView.Played);
  }
  function back() {
    setPartyUrl(null);
    void store.list(state.request, state.view);
  }
  function retry() {
    void store.list(state.request, state.view);
  }
  function previous() {
    void store.list({ ...state.request, page: (state.request.page ?? 1) - 1 }, state.view);
  }
  function next() {
    if (state.data?.next_page)
      void store.list({ ...state.request, page: state.data.next_page }, state.view);
  }
  return (
    <main>
      <CatalogToolbar request={state.request} onSearch={search} />
      {state.exploreListings && state.exploreListings.length > 0 && (
        <GameCarousel listings={state.exploreListings} onOpen={open} />
      )}
      <h2 className="section-heading">Browse games</h2>
      <CatalogFilters view={state.view} onDiscover={discover} onPlayed={played} />
      {state.loading && <CatalogLoading />}
      {state.error && (
        <div role={state.signInUrl ? "status" : "alert"} className="empty">
          <p>{state.error}</p>
          {state.signInUrl ? (
            <button onClick={signIn}>Continue with Google</button>
          ) : <button onClick={retry}>Try again</button>}
        </div>
      )}
      {state.data?.listings.length === 0 && (
        <CatalogEmpty view={state.view} request={state.request} onReset={reset} />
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
