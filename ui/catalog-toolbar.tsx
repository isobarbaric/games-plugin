import type { FormEvent } from "react";
import type { ListRequest } from "../src/listing-input";
interface CatalogToolbarProps {
  request: ListRequest;
  onSearch: (request: ListRequest) => void;
}
export function CatalogToolbar({ request, onSearch }: CatalogToolbarProps) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSearch({
      ...request,
      query: String(data.get("query") ?? "").trim(),
      page: 1,
    });
  }
  function all() {
    onSearch({ ...request, owned_only: false, page: 1 });
  }
  function owned() {
    onSearch({ ...request, owned_only: true, page: 1 });
  }
  return (
    <>
      <div className="top">
        <h1>Games</h1>
        <form onSubmit={search} role="search">
          <input
            key={request.query ?? ""}
            name="query"
            type="search"
            aria-label="Search games"
            placeholder="Search games"
            maxLength={200}
            defaultValue={request.query ?? ""}
          />
          <button type="submit" aria-label="Submit game search">
            ↵
          </button>
        </form>
      </div>
      <div className="filters" aria-label="Listing ownership">
        <button aria-pressed={!request.owned_only} onClick={all}>
          All Games
        </button>
        <button aria-pressed={!!request.owned_only} onClick={owned}>
          My Games
        </button>
      </div>
    </>
  );
}
