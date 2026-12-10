import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingIncludes: {
    "/api/mcp": ["./dist/ui/catalog.html"],
    "/preview": ["./dist/ui/catalog.html"],
  },
};
export default config;
