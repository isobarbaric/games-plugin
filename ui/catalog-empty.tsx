import type { ListRequest } from "../src/listing-input";

export function CatalogEmpty({ request, onReset }: { request: ListRequest; onReset: () => void }) {
  let message = "Published games will appear here.";
  if (request.query) message = "Try a different search.";
  else if (request.owned_only) message = "Your listings will appear here.";
  return (
    <div className="empty">
      <h3>No games found</h3>
      <p>{message}</p>
      {(request.query || request.owned_only) && <button onClick={onReset}>Show all games</button>}
    </div>
  );
}
