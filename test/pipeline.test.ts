import { afterEach, describe, expect, it, vi } from "vitest";

import { cacheKeyFor } from "../src/cache";
import { base64UrlEncode } from "../src/encoding";
import worker from "../src/index";
import { handleImageRequest } from "../src/pipeline";
import { parseImageRequest } from "../src/request";
import type { SourceImage, TransformOptions, TransformedImage, WatermarkImage } from "../src/types";
import { executionContext } from "./helpers";

function env(): Env {
  return {
    SIGNING_MODE: "development",
    ALLOWED_SOURCE_HOSTS: "images.example",
    CACHE_TTL_SECONDS: "3600",
    MAX_INPUT_BYTES: "1024",
    MAX_OUTPUT_WIDTH: "1000",
    MAX_OUTPUT_HEIGHT: "1000",
    MAX_REDIRECTS: "1",
    FETCH_TIMEOUT_MS: "1000",
    WATERMARK_URL: "https://watermarks.example/logo.png",
    ALLOWED_WATERMARK_HOSTS: "watermarks.example",
  };
}

function imageUrl(options = "w:100"): string {
  return `https://proxy.example/unsigned/${options}/${base64UrlEncode("https://images.example/cat.png")}.webp`;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("pipeline and routing", () => {
  it("returns health without exposing configuration", async () => {
    const response = await worker.fetch(
      new Request("https://proxy.example/healthz"),
      env(),
      executionContext(),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });

  it("rejects invalid signatures before source fetch", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
    );

    await expect(
      handleImageRequest(
        new Request(imageUrl().replace("unsigned", "invalid")),
        { ...env(), SIGNING_MODE: "required", SIGNING_SECRET: "secret" },
        executionContext(),
        {
          fetchImpl,
          skipCache: true,
        },
      ),
    ).rejects.toThrow(/signature is invalid/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects unsafe source URLs before source fetch", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
    );
    const request = new Request(
      `https://proxy.example/unsigned/w:100/${base64UrlEncode("http://127.0.0.1/cat.png")}.webp`,
    );

    await expect(
      handleImageRequest(request, env(), executionContext(), { fetchImpl, skipCache: true }),
    ).rejects.toThrow(/host is not allowed/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("runs a valid request through fetch and transform", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }),
    );
    const response = await handleImageRequest(new Request(imageUrl()), env(), executionContext(), {
      fetchImpl,
      skipCache: true,
      transformImpl: () => ({ bytes: new Uint8Array([9, 9]), contentType: "image/webp" }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("x-image-proxy-cache")).toBe("BYPASS");
  });

  it("returns the original source bytes and content type for plain passthrough URLs", async () => {
    const sourceBytes = new Uint8Array([1, 2, 3]);
    const fetchImpl = vi.fn(
      async () => new Response(sourceBytes, { headers: { "content-type": "image/png" } }),
    );
    const transformImpl = vi.fn((): TransformedImage => ({
      bytes: new Uint8Array([9, 9]),
      contentType: "image/webp",
    }));

    const response = await handleImageRequest(
      new Request("https://proxy.example/unsigned/plain/https://images.example/cat.png"),
      env(),
      executionContext(),
      { fetchImpl, skipCache: true, transformImpl },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(sourceBytes);
    expect(transformImpl).not.toHaveBeenCalled();
  });

  it("fetches static watermarks after source fetch and passes them to transform", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }),
    );
    const transformImpl = vi.fn(
      (
        source: SourceImage,
        options: TransformOptions,
        watermark?: WatermarkImage,
      ): TransformedImage => ({ bytes: new Uint8Array([9, 9]), contentType: "image/webp" }),
    );

    await handleImageRequest(
      new Request(imageUrl("w:100/wm:1:ce:0:0:0")),
      env(),
      executionContext(),
      { fetchImpl, skipCache: true, transformImpl },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "https://images.example/cat.png",
      expect.any(Object),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "https://watermarks.example/logo.png",
      expect.any(Object),
    );
    expect(transformImpl.mock.calls[0]?.[2]?.finalUrl).toBe("https://watermarks.example/logo.png");
  });

  it("fetches per-request watermarks and rejects unsafe watermark URLs", async () => {
    const watermarkUrl = base64UrlEncode("https://watermarks.example/custom.png");
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }),
    );

    await handleImageRequest(
      new Request(imageUrl(`w:100/wm:1:ce:0:0:0/wmu:${watermarkUrl}`)),
      env(),
      executionContext(),
      {
        fetchImpl,
        skipCache: true,
        transformImpl: () => ({ bytes: new Uint8Array([9, 9]), contentType: "image/webp" }),
      },
    );

    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "https://watermarks.example/custom.png",
      expect.any(Object),
    );

    const unsafeWatermarkUrl = base64UrlEncode("http://127.0.0.1/logo.png");
    await expect(
      handleImageRequest(
        new Request(imageUrl(`w:100/wm:1:ce:0:0:0/wmu:${unsafeWatermarkUrl}`)),
        env(),
        executionContext(),
        { fetchImpl, skipCache: true },
      ),
    ).rejects.toThrow(/Watermark URL host is not allowed/);
  });

  it("rejects invalid signatures before watermark fetch", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
    );

    await expect(
      handleImageRequest(
        new Request(imageUrl("w:100/wm:1:ce:0:0:0").replace("unsigned", "invalid")),
        { ...env(), SIGNING_MODE: "required", SIGNING_SECRET: "secret" },
        executionContext(),
        {
          fetchImpl,
          skipCache: true,
        },
      ),
    ).rejects.toThrow(/signature is invalid/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not fetch source or watermark images on cache hits", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
    );
    const getCachedResponseImpl = vi.fn(
      async () => new Response(new Uint8Array([8]), { headers: { "content-type": "image/webp" } }),
    );

    const response = await handleImageRequest(
      new Request(imageUrl("w:100/wm:1:ce:0:0:0")),
      env(),
      executionContext(),
      { fetchImpl, getCachedResponseImpl },
    );

    expect(response.headers.get("x-image-proxy-cache")).toBe("HIT");
    expect(getCachedResponseImpl).toHaveBeenCalledOnce();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("requires configured static watermark URL", async () => {
    const { WATERMARK_URL: _watermarkUrl, ...envWithoutWatermark } = env();

    await expect(
      handleImageRequest(
        new Request(imageUrl("w:100/wm:1:ce:0:0:0")),
        envWithoutWatermark,
        executionContext(),
        { skipCache: true },
      ),
    ).rejects.toThrow(/WATERMARK_URL/);
  });

  it("rejects expired requests before fetching source or watermark images", async () => {
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetchImpl = vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
    );

    await expect(
      handleImageRequest(
        new Request(imageUrl("w:100/wm:1:ce:0:0:0/expires:1704067200")),
        env(),
        executionContext(),
        { fetchImpl, skipCache: true },
      ),
    ).rejects.toThrow(/expired/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("continues processing future expiration requests", async () => {
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetchImpl = vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
    );

    const response = await handleImageRequest(
      new Request(imageUrl("w:100/expires:4102444800")),
      env(),
      executionContext(),
      {
        fetchImpl,
        skipCache: true,
        transformImpl: () => ({ bytes: new Uint8Array([9, 9]), contentType: "image/webp" }),
      },
    );

    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("varies cache keys for cachebuster and DPR identity inputs", async () => {
    const baseRequest = new Request(imageUrl("w:100"));
    const dprRequest = new Request(imageUrl("w:100/dpr:2"));
    const bustedRequest = new Request(imageUrl("w:100/cachebuster:v1"));
    const config = {
      signingMode: "development" as const,
      allowedSourceHosts: ["images.example"],
      allowedWatermarkHosts: ["watermarks.example"],
      cacheTtlSeconds: 3600,
      maxInputBytes: 1024,
      maxOutputWidth: 1000,
      maxOutputHeight: 1000,
      maxRedirects: 1,
      fetchTimeoutMs: 1000,
    };

    const baseKey = await cacheKeyFor(baseRequest, parseImageRequest(baseRequest, config));
    const dprKey = await cacheKeyFor(dprRequest, parseImageRequest(dprRequest, config));
    const bustedKey = await cacheKeyFor(bustedRequest, parseImageRequest(bustedRequest, config));

    expect(dprKey.url).not.toBe(baseKey.url);
    expect(bustedKey.url).not.toBe(baseKey.url);
  });

  it("maps route failures to safe error responses", async () => {
    const response = await worker.fetch(
      new Request("https://proxy.example/missing"),
      env(),
      executionContext(),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
