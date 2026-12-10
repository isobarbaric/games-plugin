import light from "../plugin/sidequest/assets/sidequest-outline-black.svg";
import dark from "../plugin/sidequest/assets/sidequest-outline-white.svg";
import html from "../dist/ui/catalog.html";
import { Buffer } from "node:buffer";

export const catalogIcons = [[light,"light"],[dark,"dark"]].map(([svg,theme]) => ({
  src: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"), mimeType:"image/svg+xml", theme,
}));
export const readCatalogHtml = async () => html;
