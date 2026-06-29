import { bytesToBase64Url } from "./encoding";
import type { AppConfig, CanonicalImageRequest } from "./types";

export async function cacheKeyFor(
  request: Request,
  imageRequest: CanonicalImageRequest,
): Promise<Request> {
  const url = new URL(request.url);
  url.pathname = `/__image_cache/${await sha256(imageRequest.canonicalIdentity)}`;
  url.search = "";
  return new Request(url.toString(), { method: "GET" });
}

export async function getCachedResponse(cacheKey: Request): Promise<Response | undefined> {
  if (typeof caches === "undefined") {
    return undefined;
  }
  return (await caches.default.match(cacheKey)) ?? undefined;
}

export async function putCachedResponse(
  cacheKey: Request,
  response: Response,
  ctx: ExecutionContext,
): Promise<void> {
  if (typeof caches === "undefined") {
    return;
  }
  ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
}

export function cacheableResponse(response: Response, config: AppConfig): Response {
  const cached = new Response(response.body, response);
  cached.headers.set("Cache-Control", `public, max-age=${config.cacheTtlSeconds}, immutable`);
  return cached;
}

async function sha256(value: string): Promise<string> {
  return bytesToBase64Url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
