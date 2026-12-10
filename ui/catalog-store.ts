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
  private snapshot: CatalogSnapshot = {
    request: {},
    data: null,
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
  async list(request: ListRequest) {
    const id = ++this.requestId;
    this.closeDetails();
    this.update({ request, data: null, loading: true, error: null, signInUrl: null });
    try {
      const data = pageSchema.parse(
        readToolData(
          await this.call("list_games", listSchema.parse(request)),
        ),
      );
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
      this.update({
        request,
        data: pageSchema.parse(readToolData(result)),
        loading: false,
        error: null,
        signInUrl: null,
      });
    } catch (error) {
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
    const cached = this.snapshot.data?.listings.find(game => game.id === id) ?? null;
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
