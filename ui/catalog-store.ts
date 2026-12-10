import { z } from "zod";
import { listingSchema, type Listing, type ListingPage } from "../src/model";
import { listSchema, type ListRequest } from "../src/listing-input";

export type CallTool = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown>;
const resultSchema = z.object({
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
  selected: Listing | null;
  detailLoading: boolean;
  detailError: string | null;
}
export function readToolData(result: unknown): unknown {
  const parsed = resultSchema.parse(result);
  if (parsed.isError)
    throw new Error(
      "The catalog could not complete this request. Owned listings require a connected account.",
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
    selected: null,
    detailLoading: false,
    detailError: null,
  };
  constructor(private call: CallTool) {}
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
    this.update({ request, data: null, loading: true, error: null });
    try {
      const data = pageSchema.parse(
        readToolData(
          await this.call("list_game_listings", listSchema.parse(request)),
        ),
      );
      if (id === this.requestId) this.update({ data, loading: false });
    } catch {
      if (id === this.requestId)
        this.update({
          loading: false,
          error: request.owned_only
            ? "Your games couldn’t load. A connected creator account is required for My Games."
            : "Games couldn’t load. Try again.",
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
      });
    } catch {
      this.update({
        request,
        data: null,
        loading: false,
        error:
          "Games couldn’t load. Try again, or browse All Games without signing in.",
      });
    }
  }
  async openDetails(id: string) {
    const request = ++this.detailId;
    this.update({ selected: null, detailLoading: true, detailError: null });
    try {
      const selected = listingSchema.parse(
        readToolData(await this.call("get_game_listing", { id })),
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
