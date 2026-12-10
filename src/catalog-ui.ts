import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
export const catalogIcons = [
  { src: `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "plugin/games-catalog/assets/games.svg")).toString("base64")}`, mimeType: "image/svg+xml", theme: "light" as const },
  { src: `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "plugin/games-catalog/assets/games-dark.svg")).toString("base64")}`, mimeType: "image/svg+xml", theme: "dark" as const },
];
export const catalogUiUri = "ui://games-catalog/browse-v3";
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
