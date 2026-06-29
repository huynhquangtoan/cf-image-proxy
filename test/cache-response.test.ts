import { describe, expect, it } from "vitest";

import { cacheKeyFor } from "../src/cache";
import { base64UrlEncode } from "../src/encoding";
import { ProxyError } from "../src/errors";
import { parseImageRequest } from "../src/request";
import { errorResponse, imageResponse } from "../src/responses";
import type { AppConfig } from "../src/types";

const config: AppConfig = {
  signingMode: "development",
  allowedSourceHosts: [],
  allowedWatermarkHosts: [],
  cacheTtlSeconds: 3600,
  maxInputBytes: 1024,
  maxOutputWidth: 1000,
  maxOutputHeight: 1000,
  maxRedirects: 2,
  fetchTimeoutMs: 1000,
};

describe("cache and responses", () => {
  it("derives identical cache keys for canonical-equivalent requests", async () => {
    const source = base64UrlEncode("https://images.example/cat.jpg");
    const firstRequest = new Request(`https://proxy.example/unsigned/w:100/h:200/${source}.webp`);
    const secondRequest = new Request(
      `https://proxy.example/unsigned/height:200/width:100/${source}.webp`,
    );

    const firstKey = await cacheKeyFor(firstRequest, parseImageRequest(firstRequest, config));
    const secondKey = await cacheKeyFor(secondRequest, parseImageRequest(secondRequest, config));

    expect(firstKey.url).toBe(secondKey.url);
  });

  it("varies cache keys for watermark options and per-request watermark URLs", async () => {
    const source = base64UrlEncode("https://images.example/cat.jpg");
    const firstWatermark = base64UrlEncode("https://watermarks.example/logo-a.png");
    const secondWatermark = base64UrlEncode("https://watermarks.example/logo-b.png");
    const firstRequest = new Request(
      `https://proxy.example/unsigned/w:100/wm:1:ce:0:0:0.1/wmu:${firstWatermark}/${source}.webp`,
    );
    const secondRequest = new Request(
      `https://proxy.example/unsigned/w:100/wm:0.5:ce:0:0:0.1/wmu:${firstWatermark}/${source}.webp`,
    );
    const thirdRequest = new Request(
      `https://proxy.example/unsigned/w:100/wm:1:ce:0:0:0.1/wmu:${secondWatermark}/${source}.webp`,
    );

    const firstKey = await cacheKeyFor(firstRequest, parseImageRequest(firstRequest, config));
    const secondKey = await cacheKeyFor(secondRequest, parseImageRequest(secondRequest, config));
    const thirdKey = await cacheKeyFor(thirdRequest, parseImageRequest(thirdRequest, config));

    expect(firstKey.url).not.toBe(secondKey.url);
    expect(firstKey.url).not.toBe(thirdKey.url);
  });

  it("sets image response headers", () => {
    const response = imageResponse(
      { bytes: new Uint8Array([1]), contentType: "image/webp" },
      config,
      "MISS",
    );

    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toContain("max-age=3600");
    expect(response.headers.get("x-image-proxy-cache")).toBe("MISS");
  });

  it("does not cache safe error responses", () => {
    const response = errorResponse(new ProxyError(400, "invalid_option", "Bad option"));

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
