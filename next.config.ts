import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingIncludes: {
    "/api/mcp": ["./dist/ui/catalog.html", "./plugin/sidequest/assets/*.svg"],
    "/creator/*": ["./dist/ui/catalog.html", "./plugin/sidequest/assets/*.svg"],
    "/preview": ["./dist/ui/catalog.html", "./plugin/sidequest/assets/*.svg"],
  },
};
export default config;
