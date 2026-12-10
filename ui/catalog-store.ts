import { z } from "zod";
import { readToolData, SignInRequired, type CallTool } from "./tool-result";
import { CatalogView } from "./catalog-view";
import { playHistory, type PlayHistory } from "./play-history";
import { loadPlayedGames } from "./played-games";
import { listingSchema, type Listing, type ListingPage } from "../src/model";
import { listSchema, type ListRequest } from "../src/listing-input";

const pageSchema = z.object({
  listings: z.array(listingSchema),
  next_page: z.number().int().positive().nullable(),
});
export interface CatalogSnapshot {
  request: ListRequest;
  view: CatalogView;
  data: ListingPage | null;
  exploreListings: Listing[] | null;
  loading: boolean;
  error: string | null;
  signInUrl: string | null;
  selected: Listing | null;
  detailLoading: boolean;
  detailError: string | null;
}
export class CatalogStore {
  private listeners = new Set<() => void>();
  private requestId = 0;
  private detailId = 0;
  private exploreRequest: Promise<void> | null = null;
  private snapshot: CatalogSnapshot = {
    request: {},
    view: CatalogView.Discover,
    data: null,
    exploreListings: null,
    loading: true,
    error: null,
    signInUrl: null,
    selected: null,
    detailLoading: false,
    detailError: null,
  };
  constructor(private call: CallTool, readonly openLink: (url: string) => void = url => window.location.assign(url), private readonly history: PlayHistory = playHistory) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.snapshot;
  private update(change: Partial<CatalogSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
  private async readPage(request: ListRequest): Promise<ListingPage> {
    return pageSchema.parse(
      readToolData(await this.call("list_games", listSchema.parse(request))),
    );
  }
  private loadExplore(request: ListRequest, result?: Promise<ListingPage>) {
    if (this.snapshot.exploreListings !== null || this.exploreRequest) return;
    const publicPage = !request.owned_only && !request.query && (request.page ?? 1) === 1;
    this.exploreRequest = (publicPage && result ? result : this.readPage({}))
      .then(data => { this.update({ exploreListings: data.listings }); })
      .catch(() => {
        // Discovery failures leave the browse results usable; the next navigation retries.
      })
      .finally(() => { this.exploreRequest = null; });
  }
  async list(request: ListRequest, view = CatalogView.Discover) {
    const id = ++this.requestId;
    this.closeDetails();
    this.update({ request, view, data: null, loading: true, error: null, signInUrl: null });
    try {
      const result = view === CatalogView.Played
        ? loadPlayedGames(this.call, this.history, request) : this.readPage(request);
      this.loadExplore(view === CatalogView.Played ? { owned_only: true } : request, result);
      const data = await result;
      if (id === this.requestId) this.update({ data, loading: false });
    } catch (error) {
      if (id === this.requestId)
        this.update({
          loading: false,
          signInUrl: error instanceof SignInRequired ? error.url : null,
          error: error instanceof SignInRequired ? error.message : "Sidequest couldn’t load. Try again.",
        });
    }
  }
  receive(request: ListRequest, result: unknown) {
    ++this.requestId;
    this.closeDetails();
    try {
      const data = pageSchema.parse(readToolData(result));
      this.loadExplore(request, Promise.resolve(data));
      this.update({
        request,
        view: CatalogView.Discover,
        data,
        loading: false,
        error: null,
        signInUrl: null,
      });
    } catch (error) {
      this.loadExplore(request);
      this.update({
        request,
        view: CatalogView.Discover,
        data: null,
        loading: false,
        signInUrl: error instanceof SignInRequired ? error.url : null,
        error: error instanceof SignInRequired ? error.message : "Sidequest couldn’t load. Try again.",
      });
    }
  }
  async openDetails(id: string) {
    const request = ++this.detailId;
    const cached = this.snapshot.data?.listings.find(game => game.id === id)
      ?? this.snapshot.exploreListings?.find(game => game.id === id) ?? null;
    this.update({ selected: cached, detailLoading: true, detailError: null });
    try {
      const selected = listingSchema.parse(
        readToolData(await this.call("get_game", { id })),
      );
      if (selected.id !== id) throw new Error("Unexpected game details");
      if (request === this.detailId)
        this.update({ selected, detailLoading: false });
    } catch {
      if (request === this.detailId)
        this.update({
          detailLoading: false,
          detailError:
            "This game is no longer available, or couldn’t be loaded.",
        });
    }
  }
  closeDetails = () => {
    ++this.detailId;
    this.update({ selected: null, detailLoading: false, detailError: null });
  };
}
