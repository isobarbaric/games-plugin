import { z } from "zod";
import { listingSchema, type Listing, type ListingPage } from "../src/model";
import { listSchema, type ListRequest } from "../src/listing-input";

export type CallTool = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown>;
const resultSchema = z.object({
  _meta: z.object({ "sidequest/sign-in": z.string().optional() }).optional(),
  isError: z.boolean().optional(),
  structuredContent: z.object({ data: z.unknown() }).optional(),
});
const pageSchema = z.object({
  listings: z.array(listingSchema),
  next_page: z.number().int().positive().nullable(),
});
export interface CatalogSnapshot {
  request: ListRequest;
  data: ListingPage | null;
  exploreListings: Listing[] | null;
  loading: boolean;
  error: string | null;
  signInUrl: string | null;
  selected: Listing | null;
  detailLoading: boolean;
  detailError: string | null;
}
class SignInRequired extends Error {
  constructor(readonly url: string) { super("Sign in to see your games."); }
}
export function readToolData(result: unknown): unknown {
  const parsed = resultSchema.parse(result);
  const signIn = parsed._meta?.["sidequest/sign-in"];
  if (parsed.isError && signIn) {
    const url = new URL(signIn);
    if ((url.protocol === "https:" || (url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname))) && url.pathname === "/creator/sign-in")
      throw new SignInRequired(url.href);
  }
  if (parsed.isError)
    throw new Error(
      "The catalog could not complete this request.",
    );
  return parsed.structuredContent?.data;
}
export class CatalogStore {
  private listeners = new Set<() => void>();
  private requestId = 0;
  private detailId = 0;
  private exploreRequest: Promise<void> | null = null;
  private snapshot: CatalogSnapshot = {
    request: {},
    data: null,
    exploreListings: null,
    loading: true,
    error: null,
    signInUrl: null,
    selected: null,
    detailLoading: false,
    detailError: null,
  };
  constructor(private call: CallTool, readonly openLink: (url: string) => void = url => window.location.assign(url)) {}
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
  async list(request: ListRequest) {
    const id = ++this.requestId;
    this.closeDetails();
    this.update({ request, data: null, loading: true, error: null, signInUrl: null });
    try {
      const result = this.readPage(request);
      this.loadExplore(request, result);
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
        data,
        loading: false,
        error: null,
        signInUrl: null,
      });
    } catch (error) {
      this.loadExplore(request);
      this.update({
        request,
        data: null,
        loading: false,
        signInUrl: error instanceof SignInRequired ? error.url : null,
        error: error instanceof SignInRequired ? error.message : "Sidequest couldn’t load. Try again.",
      });
    }
  }
  async openDetails(id: string) {
    const request = ++this.detailId;
    this.update({ selected: null, detailLoading: true, detailError: null });
    try {
      const selected = listingSchema.parse(
        readToolData(await this.call("get_game", { id })),
      );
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
