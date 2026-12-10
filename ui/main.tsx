import { createRoot } from "react-dom/client";
import { Catalog } from "./catalog";
import { type CatalogStore } from "./catalog-store";
import { connectHost } from "./host";
import { connectPreview } from "./preview";
const container = document.getElementById("root");
if (!container) throw new Error("Missing catalog root");
const root = createRoot(container);
function render(store: CatalogStore) {
  root.render(<Catalog store={store} />);
}
const connection =
  window.parent === window ? connectPreview(render) : connectHost(render);
connection.catch(() => {
  root.render(
    <main>
      <h1>Games couldn’t connect</h1>
      <p>Reopen Games to try again.</p>
    </main>,
  );
});
