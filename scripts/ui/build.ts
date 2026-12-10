import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const result = await build({
  entryPoints: ["ui/main.tsx"],
  bundle: true,
  loader: { ".png": "dataurl" },
  write: false,
  minify: true,
  platform: "browser",
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"' },
});
const script = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
const css = await readFile("ui/styles.css", "utf8");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sidequest</title><style>${css}</style></head><body><div id="root"><p>Connecting to Sidequest…</p></div><script type="module">${script}</script></body></html>`;
await mkdir("dist/ui", { recursive: true });
await writeFile("dist/ui/catalog.html", html);
