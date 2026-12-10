import { CatalogView } from "./catalog-view";

interface CatalogFiltersProps {
  view: CatalogView;
  onDiscover: () => void;
  onPlayed: () => void;
}
export function CatalogFilters({ view, onDiscover, onPlayed }: CatalogFiltersProps) {
  return (
    <div className="filters" aria-label="Game collection">
      <button aria-pressed={view === CatalogView.Discover} onClick={onDiscover}>Discover</button>
      <button aria-pressed={view === CatalogView.Played} onClick={onPlayed}>My Games</button>
    </div>
  );
}
