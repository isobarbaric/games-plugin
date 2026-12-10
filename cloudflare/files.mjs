import light from "../plugin/games-catalog/assets/games.svg";
import dark from "../plugin/games-catalog/assets/games-dark.svg";
import html from "../dist/ui/catalog.html";
import { Buffer } from "node:buffer";

export const catalogIcons = [[light,"light"],[dark,"dark"]].map(([svg,theme]) => ({
  src: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"), mimeType:"image/svg+xml", theme,
}));
export const readCatalogHtml = async () => html;
