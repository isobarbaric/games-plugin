import { SignJWT, jwtVerify } from "jose";
import { Buffer } from "node:buffer";

const audience = "sidequest-dev-r2-put";
const staging = /^staging\/[a-f0-9-]{36}$/;

export function bucketStorage(env) {
  return {
    async uploadUrl(key, mime, bytes) {
      const token = await new SignJWT({key,mime,bytes}).setProtectedHeader({alg:"HS256"})
        .setAudience(audience).setIssuedAt().setExpirationTime("15m").sign(secret(env));
      const url = new URL("/uploads", env.MCP_RESOURCE_URL);
      url.searchParams.set("ticket",token);
      return url.href;
    },
    async read(key, bytes) {
      const obj = await env.GAME_FILES.get(key, {range:{offset:0,length:bytes+1}});
      if (!obj) throw new Error("Missing object");
      return Buffer.from(await obj.arrayBuffer());
    },
    async put(key, mime, data) {
      await env.GAME_FILES.put(key,data,{httpMetadata:{contentType:mime}});
    },
  };
}
function secret(env) {
  if (!env.UPLOAD_SIGNING_KEY) throw new Error("Missing signing key");
  return new TextEncoder().encode(env.UPLOAD_SIGNING_KEY);
}
export async function acceptUpload(request, env) {
  let claims;
  try {
    const ticket = new URL(request.url).searchParams.get("ticket");
    claims = (await jwtVerify(ticket,secret(env),{algorithms:["HS256"],audience,requiredClaims:["exp"]})).payload;
  } catch { return new Response("Invalid or expired upload", {status:403}); }
  if (!staging.test(claims.key) || !Number.isSafeInteger(claims.bytes) || claims.bytes < 1 || claims.bytes > 4*1024*1024 ||
    request.headers.get("content-length") !== String(claims.bytes) || request.headers.get("content-type") !== claims.mime || !request.body)
    return new Response("Upload does not match the prepared file", {status:400});
  await env.GAME_FILES.put(claims.key,request.body,{httpMetadata:{contentType:claims.mime}});
  return new Response(null,{status:204});
}
