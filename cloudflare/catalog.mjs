import { POST as publicMcp } from "../app/api/mcp/route";
import { POST as creatorMcp } from "../app/creator/mcp/route";
import { GET as creatorPage } from "../app/creator/sign-in/route";
import { GET as next } from "../app/api/games/next/route";
import { GET as thumbnail } from "../app/api/games/thumbnails/[id]/route";
import { GET as metadata } from "../app/.well-known/oauth-protected-resource/route";
import { withCatalog } from "../src/catalog-runtime";
import { createDatabase } from "../src/database";
import { ListingService } from "../src/service";
import { readCatalogHtml } from "#catalog-files";
import { bucketStorage, acceptUpload } from "./storage.mjs";

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const method = request.method;
    if (method === "GET" && path === "/") return new Response(await readCatalogHtml(),{headers:{"Content-Type":"text/html; charset=utf-8"}});
    if (method === "GET" && path === "/creator/sign-in") return creatorPage(request);
    if (method === "GET" && path === "/.well-known/oauth-protected-resource") return metadata();
    if (method === "PUT" && path === "/uploads") return acceptUpload(request,env);
    const id = /^\/api\/games\/thumbnails\/([^/]+)$/.exec(path)?.[1];
    let handle;
    if (method === "POST" && path === "/api/mcp") handle = publicMcp;
    else if (method === "POST" && path === "/creator/mcp") handle = creatorMcp;
    else if (method === "GET" && path === "/api/games/next") handle = next;
    else if (method === "GET" && id) handle = req => thumbnail(req,{params:Promise.resolve({id})});
    else return new Response("Not found",{status:404});
    const connection = env.HYPERDRIVE?.connectionString;
    if (!connection) return new Response("Catalog database is not connected",{status:503});
    const service = new ListingService(createDatabase(connection,1),() => bucketStorage(env));
    return withCatalog(service,() => handle(request));
  },
};
