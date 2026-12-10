import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingIncludes: {
    "/api/mcp": ["./dist/ui/catalog.html", "./plugin/games-catalog/assets/*.svg"],
    "/creator/*": ["./dist/ui/catalog.html", "./plugin/games-catalog/assets/*.svg"],
    "/preview": ["./dist/ui/catalog.html", "./plugin/games-catalog/assets/*.svg"],
  },
};
export default config;
