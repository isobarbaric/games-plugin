import type { ListRequest } from "../src/listing-input";

export function CatalogEmpty({ request, onReset }: { request: ListRequest; onReset: () => void }) {
  let message = "";
  if (request.query) message = "Try a different search.";
  else if (request.owned_only) message = "Drafts and published listings appear here.";
  return (
    <div className="empty">
      <h3>{request.query ? "No matching games" : request.owned_only ? "No games yet" : "No published games yet"}</h3>
      {message && <p>{message}</p>}
      {(request.query || request.owned_only) && <button onClick={onReset}>Show all games</button>}
    </div>
  );
}
