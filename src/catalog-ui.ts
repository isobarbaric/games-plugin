import type { McpServer } from "@modelcontextprotocol/server";
import { catalogIcons, readCatalogHtml } from "#catalog-files";
export { catalogIcons, readCatalogHtml };
export const catalogUiUri = "ui://sidequest/browse";
export const catalogUiMeta = {
  ui: { resourceUri: catalogUiUri },
  "openai/iconStyle": "monochrome",
  "openai/ui": { entrypoints: [{ type: "global" }, { type: "thread" }] },
};
export function registerCatalogUi(server: McpServer) {
  // Existing panels can retain the resource URI from earlier tool discovery.
  const resources = [
    { name: "sidequest-ui", uri: catalogUiUri },
    { name: "sidequest-ui-v6", uri: "ui://sidequest/browse-v6" },
    { name: "sidequest-ui-v5", uri: "ui://sidequest/browse-v5" },
  ];
  for (const { name, uri } of resources) {
    server.registerResource(
      name,
      uri,
      { mimeType: "text/html;profile=mcp-app" },
      async () => ({
        contents: [
          {
            uri,
            mimeType: "text/html;profile=mcp-app",
            text: await readCatalogHtml(),
            _meta: {
              ui: { csp: { frameDomains: ["https://sidequest-party-dev.melbourneandrew.com"], connectDomains: [], resourceDomains: ["https:"], redirectDomains: ["https://sidequest-party-dev.melbourneandrew.com"] } },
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
}
