import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
export const catalogUiUri = "ui://games-catalog/browse-v2";
export const catalogUiMeta = {
  ui: { resourceUri: catalogUiUri },
  "openai/ui": { entrypoints: [{ type: "global" }, { type: "thread" }] },
};
export function readCatalogHtml() {
  return readFile(join(process.cwd(), "dist/ui/catalog.html"), "utf8");
}
export function registerCatalogUi(server: McpServer) {
  server.registerResource(
    "games-catalog-ui",
    catalogUiUri,
    { mimeType: "text/html;profile=mcp-app" },
    async () => ({
      contents: [
        {
          uri: catalogUiUri,
          mimeType: "text/html;profile=mcp-app",
          text: await readCatalogHtml(),
          _meta: {
            ui: { csp: { connectDomains: [], resourceDomains: ["https:"] } },
            "openai/ui": {
              availableDisplayModes: ["inline", "fullscreen"],
              preferredDisplayMode: "fullscreen",
            },
          },
        },
      ],
    }),
  );
}
