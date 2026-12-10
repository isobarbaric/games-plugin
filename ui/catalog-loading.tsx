export function CatalogLoading() {
  return (
    <div role="status">
      <span className="loading-message">Loading games…</span>
      <div className="skeleton-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <div key={index} />)}
      </div>
    </div>
  );
}
