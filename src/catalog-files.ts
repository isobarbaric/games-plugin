import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join } from "node:path";
export const catalogIcons = [
  { src: `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "plugin/sidequest/assets/sidequest-outline-white.svg")).toString("base64")}`, mimeType: "image/svg+xml", theme: "light" as const },
  { src: `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "plugin/sidequest/assets/sidequest-outline-white.svg")).toString("base64")}`, mimeType: "image/svg+xml", theme: "dark" as const },
];
export function readCatalogHtml() {
  return readFile(join(process.cwd(), "dist/ui/catalog.html"), "utf8");
}
