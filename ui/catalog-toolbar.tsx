import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { ListRequest } from "../src/listing-input";
interface CatalogToolbarProps {
  request: ListRequest;
  onSearch: (request: ListRequest) => void;
}
export function CatalogToolbar({ request, onSearch }: CatalogToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [submittedQuery, setSubmittedQuery] = useState<string>(request.query ?? "");
  const [query, setQuery] = useState<string>(submittedQuery);
  if (submittedQuery !== (request.query ?? "")) {
    setSubmittedQuery(request.query ?? "");
    setQuery(request.query ?? "");
  }
  function changeQuery(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.currentTarget.value);
  }
  function clear() {
    setQuery("");
    inputRef.current?.focus();
    onSearch({ ...request, query: "", page: 1 });
  }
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
    <div className="top">
      <h1>Sidequest</h1>
      <form onSubmit={search} role="search">
        <span className="search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          name="query"
          type="search"
          aria-label="Search games"
          placeholder="Search"
          maxLength={200}
          value={query}
          onChange={changeQuery}
        />
        <button className="search-clear" type="button" aria-label="Clear search" onClick={clear}>
          <span aria-hidden="true">×</span>
        </button>
      </form>
    </div>
  );
}
