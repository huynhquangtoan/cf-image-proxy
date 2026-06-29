import { ProxyError } from "./errors";
import type { AppConfig, SigningMode } from "./types";

const DEFAULTS = {
  cacheTtlSeconds: 31_536_000,
  maxInputBytes: 5 * 1024 * 1024,
  maxOutputWidth: 4096,
  maxOutputHeight: 4096,
  maxRedirects: 3,
  fetchTimeoutMs: 5000,
};

export function loadConfig(env: Env): AppConfig {
  const signingMode = parseSigningMode(env.SIGNING_MODE ?? "development");
  const signingSecret = emptyToUndefined(env.SIGNING_SECRET);

  if (signingMode === "required" && !signingSecret) {
    throw new ProxyError(
      500,
      "missing_secret",
      "SIGNING_SECRET must be configured when SIGNING_MODE is required.",
    );
  }

  const watermarkUrl = parseOptionalUrl(env.WATERMARK_URL, "WATERMARK_URL");

  return {
    signingMode,
    ...(signingSecret ? { signingSecret } : {}),
    allowedSourceHosts: parseCsv(env.ALLOWED_SOURCE_HOSTS),
    ...(watermarkUrl ? { watermarkUrl } : {}),
    allowedWatermarkHosts: parseCsv(env.ALLOWED_WATERMARK_HOSTS),
    cacheTtlSeconds: parsePositiveInteger(env.CACHE_TTL_SECONDS, DEFAULTS.cacheTtlSeconds),
    maxInputBytes: parsePositiveInteger(env.MAX_INPUT_BYTES, DEFAULTS.maxInputBytes),
    maxOutputWidth: parsePositiveInteger(env.MAX_OUTPUT_WIDTH, DEFAULTS.maxOutputWidth),
    maxOutputHeight: parsePositiveInteger(env.MAX_OUTPUT_HEIGHT, DEFAULTS.maxOutputHeight),
    maxRedirects: parsePositiveInteger(env.MAX_REDIRECTS, DEFAULTS.maxRedirects, {
      allowZero: true,
    }),
    fetchTimeoutMs: parsePositiveInteger(env.FETCH_TIMEOUT_MS, DEFAULTS.fetchTimeoutMs),
  };
}

function parseSigningMode(value: string): SigningMode {
  if (value === "development" || value === "optional" || value === "required") {
    return value;
  }
  throw new ProxyError(500, "invalid_request", `Unsupported SIGNING_MODE: ${value}`);
}

function parseCsv(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function parseOptionalUrl(value: string | undefined, name: string): URL | undefined {
  const trimmed = emptyToUndefined(value);
  if (!trimmed) {
    return undefined;
  }
  try {
    return new URL(trimmed);
  } catch {
    throw new ProxyError(500, "invalid_request", `${name} must be a valid absolute URL.`);
  }
}

function parsePositiveInteger(
  value: string | undefined,
  fallback: number,
  options: { allowZero?: boolean } = {},
): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  const valid = Number.isInteger(parsed) && (options.allowZero ? parsed >= 0 : parsed > 0);
  if (!valid) {
    throw new ProxyError(500, "invalid_request", `Invalid numeric environment value: ${value}`);
  }
  return parsed;
}

function emptyToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
