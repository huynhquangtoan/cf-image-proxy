import { cacheKeyFor, cacheableResponse, getCachedResponse, putCachedResponse } from "./cache";
import { loadConfig } from "./config";
import { ProxyError } from "./errors";
import { fetchSourceImage, fetchWatermarkImage } from "./fetcher";
import { parseImageRequest } from "./request";
import { imageResponse } from "./responses";
import { validateSourceUrl, validateWatermarkUrl } from "./security";
import { verifySignature } from "./signing";
import { transformImage } from "./transformer";
import type {
  AppConfig,
  SourceImage,
  TransformOptions,
  TransformedImage,
  WatermarkImage,
} from "./types";

export interface PipelineOptions {
  fetchImpl?: typeof fetch;
  skipCache?: boolean;
  getCachedResponseImpl?: typeof getCachedResponse;
  putCachedResponseImpl?: typeof putCachedResponse;
  transformImpl?: (
    source: SourceImage,
    options: TransformOptions,
    watermark?: WatermarkImage,
  ) => TransformedImage;
}

export async function handleImageRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  options: PipelineOptions = {},
): Promise<Response> {
  const config = loadConfig(env);
  const imageRequest = parseImageRequest(request, config);

  await verifySignature(imageRequest, config);
  validateExpiration(imageRequest.options.expires);
  validateSourceUrl(imageRequest.sourceUrl, config);

  const watermarkUrl = resolveWatermarkUrl(imageRequest.options, config);
  if (watermarkUrl) {
    validateWatermarkUrl(watermarkUrl, config);
  }

  const cacheKey = await cacheKeyFor(request, imageRequest);
  if (!options.skipCache) {
    const cached = await (options.getCachedResponseImpl ?? getCachedResponse)(cacheKey);
    if (cached) {
      const hit = new Response(cached.body, cached);
      hit.headers.set("X-Image-Proxy-Cache", "HIT");
      return hit;
    }
  }

  const fetchOptions = options.fetchImpl ? { fetchImpl: options.fetchImpl } : {};
  const source = await fetchSourceImage(imageRequest.sourceUrl, config, fetchOptions);
  const watermark = watermarkUrl
    ? await fetchWatermarkImage(watermarkUrl, config, fetchOptions)
    : undefined;
  const output =
    imageRequest.options.format === "source"
      ? { bytes: source.bytes, contentType: source.contentType }
      : (options.transformImpl ?? transformImage)(source, imageRequest.options, watermark);
  const response = imageResponse(output, config, options.skipCache ? "BYPASS" : "MISS");

  if (!options.skipCache) {
    await (options.putCachedResponseImpl ?? putCachedResponse)(
      cacheKey,
      cacheableResponse(response.clone(), config),
      ctx,
    );
  }

  return response;
}

function validateExpiration(expires: number | undefined): void {
  if (expires === undefined) {
    return;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (expires <= nowSeconds) {
    throw new ProxyError(403, "expired_request", "Image request has expired.");
  }
}

function resolveWatermarkUrl(options: TransformOptions, config: AppConfig): URL | undefined {
  if (!options.watermark) {
    return undefined;
  }
  if (options.watermark.sourceMode === "request") {
    return options.watermark.url;
  }
  if (!config.watermarkUrl) {
    throw new ProxyError(
      400,
      "missing_watermark_url",
      "WATERMARK_URL must be configured when using static watermark options.",
    );
  }
  return config.watermarkUrl;
}
