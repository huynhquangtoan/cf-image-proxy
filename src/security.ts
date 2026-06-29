import { ProxyError, type ErrorCode } from "./errors";
import type { AppConfig } from "./types";

const LOCALHOST_NAMES = new Set(["localhost", "localhost."]);

export function validateSourceUrl(sourceUrl: URL, config: AppConfig): void {
  validateImageUrl(sourceUrl, config.allowedSourceHosts, {
    code: "unsafe_source_url",
    label: "Source",
  });
}

export function validateWatermarkUrl(watermarkUrl: URL, config: AppConfig): void {
  validateImageUrl(
    watermarkUrl,
    config.allowedWatermarkHosts.length > 0
      ? config.allowedWatermarkHosts
      : config.allowedSourceHosts,
    {
      code: "unsafe_watermark_url",
      label: "Watermark",
    },
  );
}

function validateImageUrl(
  url: URL,
  allowedHosts: string[],
  error: { code: ErrorCode; label: string },
): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ProxyError(400, error.code, `${error.label} URL must use http or https.`);
  }
  if (url.username || url.password) {
    throw new ProxyError(400, error.code, `${error.label} URL credentials are not allowed.`);
  }

  const hostname = url.hostname.toLowerCase();
  if (isUnsafeHostname(hostname)) {
    throw new ProxyError(400, error.code, `${error.label} URL host is not allowed.`);
  }

  if (allowedHosts.length > 0 && !matchesAllowedHost(hostname, allowedHosts)) {
    throw new ProxyError(400, error.code, `${error.label} URL host is not in the allowlist.`);
  }
}

function matchesAllowedHost(hostname: string, allowedHosts: string[]): boolean {
  return allowedHosts.some(
    (allowed) => allowed === "*" || hostname === allowed || hostname.endsWith(`.${allowed}`),
  );
}

function isUnsafeHostname(hostname: string): boolean {
  if (LOCALHOST_NAMES.has(hostname) || hostname.endsWith(".localhost")) {
    return true;
  }
  const withoutBrackets = hostname.replace(/^\[|\]$/g, "");
  if (
    withoutBrackets === "::1" ||
    withoutBrackets.startsWith("fe80:") ||
    withoutBrackets.startsWith("fc") ||
    withoutBrackets.startsWith("fd")
  ) {
    return true;
  }
  const ipv4 = parseIpv4(withoutBrackets);
  return ipv4 ? isPrivateIpv4(ipv4) : false;
}

function parseIpv4(hostname: string): [number, number, number, number] | undefined {
  const parts = hostname.split(".");
  if (parts.length !== 4) {
    return undefined;
  }
  const parsed = parts.map((part) => Number(part));
  if (parsed.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return undefined;
  }
  return parsed as [number, number, number, number];
}

function isPrivateIpv4([a, b]: [number, number, number, number]): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}
