import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { CatalogStore } from "./catalog-store";
export async function connectPreview(render: (store: CatalogStore) => void) {
  const creator = window.location.pathname === "/creator/sign-in";
  const client = new Client({
    name: "games-catalog-browser-preview",
    version: "0.1.0",
  });
  await client.connect(
    new StreamableHTTPClientTransport(
      new URL(creator ? "/creator/mcp" : "/api/mcp", window.location.origin),
    ),
  );
  const store = new CatalogStore((name, args) =>
    client.callTool({ name, arguments: args }),
  );
  render(store);
  await store.list({owned_only: creator});
  window.addEventListener(
    "pagehide",
    () => {
      void client.close();
    },
    { once: true },
  );
}
