import type { McpServer } from "@modelcontextprotocol/server";
import { catalogIcons, readCatalogHtml } from "#catalog-files";
export { catalogIcons, readCatalogHtml };
export const catalogUiUri = "ui://games-catalog/browse-v5";
export const catalogUiMeta = {
  ui: { resourceUri: catalogUiUri },
  "openai/ui": { entrypoints: [{ type: "global" }, { type: "thread" }] },
};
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
