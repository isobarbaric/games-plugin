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

    </>
  );
}
