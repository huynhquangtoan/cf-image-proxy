import { isProxyError } from "./errors";
import type { AppConfig, TransformedImage } from "./types";

export function imageResponse(
  image: TransformedImage,
  config: AppConfig,
  cacheStatus: "HIT" | "MISS" | "BYPASS",
): Response {
  return new Response(image.bytes, {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": `public, max-age=${config.cacheTtlSeconds}, immutable`,
      "X-Image-Proxy-Cache": cacheStatus,
    },
  });
}

export function errorResponse(error: unknown): Response {
  const status = isProxyError(error) ? error.status : 500;
  const code = isProxyError(error) ? error.code : "transform_failed";
  const message = isProxyError(error) ? error.message : "Unexpected image proxy error.";

  return Response.json(
    { error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Image-Proxy-Cache": "BYPASS",
      },
    },
  );
}
