import type { ListRequest } from "../src/listing-input";
import { CatalogView } from "./catalog-view";

interface CatalogEmptyProps {
  request: ListRequest;
  view: CatalogView;
  onReset: () => void;
}
export function CatalogEmpty({ request, view, onReset }: CatalogEmptyProps) {
  if (!request.query && view === CatalogView.Played) {
    return <div className="empty"><p>No games played yet</p></div>;
  }
  const title = request.query ? "No matching games" : "No games found";
  const message = request.query ? "Try a different search." : "Check back for new games.";
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{message}</p>
      {request.query && <button onClick={onReset}>Clear search</button>}
    </div>
  );
}
