import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { CatalogStore } from "./catalog-store";
export async function connectPreview(render: (store: CatalogStore) => void) {
  const client = new Client({
    name: "games-catalog-browser-preview",
    version: "0.2.0",
  });
  await client.connect(
    new StreamableHTTPClientTransport(
      new URL("/api/mcp", window.location.origin),
    ),
  );
  const store = new CatalogStore((name, args) =>
    client.callTool({ name, arguments: args }),
  );
  render(store);
  await store.list({});
  window.addEventListener(
    "pagehide",
    () => {
      void client.close();
    },
    { once: true },
  );
}
