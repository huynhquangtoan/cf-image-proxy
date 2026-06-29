import { ProxyError, type ErrorCode } from "./errors";
import { validateSourceUrl, validateWatermarkUrl } from "./security";
import type { AppConfig, SourceImage } from "./types";

const ACCEPTED_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

type ImageAssetKind = "source" | "watermark";
type AssetErrorSuffix = "fetch_failed" | "non_image" | "too_large";

export interface FetchSourceOptions {
  fetchImpl?: typeof fetch;
}

export async function fetchSourceImage(
  sourceUrl: URL,
  config: AppConfig,
  options: FetchSourceOptions = {},
): Promise<SourceImage> {
  return fetchImageAsset(sourceUrl, config, "source", options);
}

export async function fetchWatermarkImage(
  watermarkUrl: URL,
  config: AppConfig,
  options: FetchSourceOptions = {},
): Promise<SourceImage> {
  return fetchImageAsset(watermarkUrl, config, "watermark", options);
}

async function fetchImageAsset(
  sourceUrl: URL,
  config: AppConfig,
  kind: ImageAssetKind,
  options: FetchSourceOptions,
): Promise<SourceImage> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let currentUrl = new URL(sourceUrl.href);

  for (let redirectCount = 0; redirectCount <= config.maxRedirects; redirectCount += 1) {
    validateImageAssetUrl(currentUrl, config, kind);
    const response = await fetchWithTimeout(
      fetchImpl,
      currentUrl.href,
      config.fetchTimeoutMs,
      kind,
    );

    if (isRedirect(response.status)) {
      if (redirectCount === config.maxRedirects) {
        throw assetError(502, kind, "fetch_failed", `${labelFor(kind)} redirect limit exceeded.`);
      }
      const location = response.headers.get("location");
      if (!location) {
        throw assetError(
          502,
          kind,
          "fetch_failed",
          `${labelFor(kind)} redirect is missing a Location header.`,
        );
      }
      currentUrl = new URL(location, currentUrl);
      continue;
    }

    if (!response.ok) {
      throw assetError(
        502,
        kind,
        "fetch_failed",
        `${labelFor(kind)} fetch failed with status ${response.status}.`,
      );
    }

    const contentType = normalizeContentType(response.headers.get("content-type"));
    if (!contentType || !ACCEPTED_CONTENT_TYPES.has(contentType)) {
      throw assetError(
        415,
        kind,
        "non_image",
        `${labelFor(kind)} response is not a supported image type.`,
      );
    }

    const contentLength = response.headers.get("content-length");
    if (contentLength && Number(contentLength) > config.maxInputBytes) {
      throw assetError(
        413,
        kind,
        "too_large",
        `${labelFor(kind)} image exceeds the configured byte limit.`,
      );
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > config.maxInputBytes) {
      throw assetError(
        413,
        kind,
        "too_large",
        `${labelFor(kind)} image exceeds the configured byte limit.`,
      );
    }

    return {
      bytes,
      contentType,
      finalUrl: currentUrl.href,
      ...(response.headers.get("etag") ? { etag: response.headers.get("etag")! } : {}),
      ...(response.headers.get("last-modified")
        ? { lastModified: response.headers.get("last-modified")! }
        : {}),
    };
  }

  throw assetError(502, kind, "fetch_failed", `${labelFor(kind)} fetch failed.`);
}

function validateImageAssetUrl(url: URL, config: AppConfig, kind: ImageAssetKind): void {
  if (kind === "watermark") {
    validateWatermarkUrl(url, config);
    return;
  }
  validateSourceUrl(url, config);
}

function assetError(
  status: number,
  kind: ImageAssetKind,
  suffix: AssetErrorSuffix,
  message: string,
): ProxyError {
  return new ProxyError(
    status,
    kind === "source" ? sourceCodeFor(suffix) : watermarkCodeFor(suffix),
    message,
  );
}

function sourceCodeFor(suffix: AssetErrorSuffix): ErrorCode {
  switch (suffix) {
    case "fetch_failed":
      return "source_fetch_failed";
    case "non_image":
      return "non_image_source";
    case "too_large":
      return "source_too_large";
  }
}

function watermarkCodeFor(suffix: AssetErrorSuffix): ErrorCode {
  switch (suffix) {
    case "fetch_failed":
      return "watermark_fetch_failed";
    case "non_image":
      return "watermark_non_image";
    case "too_large":
      return "watermark_too_large";
  }
}

function labelFor(kind: ImageAssetKind): string {
  return kind === "source" ? "Source" : "Watermark";
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function normalizeContentType(value: string | null): string | undefined {
  return value?.split(";", 1)[0]?.trim().toLowerCase();
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number,
  kind: ImageAssetKind,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { redirect: "manual", signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw assetError(504, kind, "fetch_failed", `${labelFor(kind)} fetch timed out.`);
    }
    throw assetError(502, kind, "fetch_failed", `${labelFor(kind)} fetch failed.`);
  } finally {
    clearTimeout(timeout);
  }
}
