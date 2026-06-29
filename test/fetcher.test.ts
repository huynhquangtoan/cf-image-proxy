import { describe, expect, it, vi } from "vitest";

import { fetchSourceImage, fetchWatermarkImage } from "../src/fetcher";
import type { AppConfig } from "../src/types";

const config: AppConfig = {
  signingMode: "development",
  allowedSourceHosts: ["images.example"],
  allowedWatermarkHosts: ["watermarks.example"],
  cacheTtlSeconds: 3600,
  maxInputBytes: 4,
  maxOutputWidth: 1000,
  maxOutputHeight: 1000,
  maxRedirects: 1,
  fetchTimeoutMs: 1000,
};

describe("source fetcher", () => {
  it("fetches supported image responses", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }),
    );

    const source = await fetchSourceImage(new URL("https://images.example/cat.png"), config, {
      fetchImpl,
    });

    expect(source.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(source.contentType).toBe("image/png");
  });

  it("follows safe redirects within the configured limit", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://cdn.images.example/cat.png" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([1]), { headers: { "content-type": "image/png" } }),
      );

    const source = await fetchSourceImage(new URL("https://images.example/cat.png"), config, {
      fetchImpl,
    });

    expect(source.finalUrl).toBe("https://cdn.images.example/cat.png");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects oversized content-length before reading the body", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1]), {
          headers: { "content-type": "image/png", "content-length": "5" },
        }),
    );

    await expect(
      fetchSourceImage(new URL("https://images.example/cat.png"), config, { fetchImpl }),
    ).rejects.toThrow(/byte limit/);
  });

  it("rejects oversized bodies", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3, 4, 5]), { headers: { "content-type": "image/png" } }),
    );

    await expect(
      fetchSourceImage(new URL("https://images.example/cat.png"), config, { fetchImpl }),
    ).rejects.toThrow(/byte limit/);
  });

  it("rejects non-image responses", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("nope", { headers: { "content-type": "text/plain" } }),
    );

    await expect(
      fetchSourceImage(new URL("https://images.example/cat.txt"), config, { fetchImpl }),
    ).rejects.toThrow(/supported image/);
  });

  it("maps network errors", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("network down");
    });

    await expect(
      fetchSourceImage(new URL("https://images.example/cat.png"), config, { fetchImpl }),
    ).rejects.toThrow(/Source fetch failed/);
  });

  it("fetches watermark images through watermark host validation", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }),
    );

    const watermark = await fetchWatermarkImage(
      new URL("https://watermarks.example/logo.png"),
      config,
      { fetchImpl },
    );

    expect(watermark.contentType).toBe("image/png");
    await expect(
      fetchWatermarkImage(new URL("https://images.example/logo.png"), config, { fetchImpl }),
    ).rejects.toThrow(/Watermark URL host is not in the allowlist/);
  });
});
