import { describe, expect, it } from "vitest";

import { base64UrlEncode } from "../src/encoding";
import { ProxyError } from "../src/errors";
import { canonicalizeOptions, parseImageRequest } from "../src/request";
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

function requestFor(
  options: string,
  source = "https://images.example/cat.jpg",
  extension = "webp",
) {
  return new Request(
    `https://proxy.example/unsigned/${options}/${base64UrlEncode(source)}.${extension}`,
  );
}

describe("request parsing", () => {
  it("parses imgproxy processing options and encoded source extension", () => {
    const parsed = parseImageRequest(
      requestFor(
        "height:200/width:300/resizing_type:fill/quality:80/rotate:90",
        "https://images.example/cat.jpg",
        "jpg",
      ),
      config,
    );

    expect(parsed.sourceUrl.href).toBe("https://images.example/cat.jpg");
    expect(parsed.options).toEqual({
      width: 300,
      height: 200,
      fit: "cover",
      gravity: "ce",
      rotate: 90,
      filter: "none",
      format: "jpeg",
      quality: 80,
    });
    expect(parsed.canonicalOptions).toBe("w:300/h:200/rt:fill/g:ce/rot:90/filter:none/f:jpeg/q:80");
  });

  it("maps resize shorthand to dimensions and fit mode", () => {
    const parsed = parseImageRequest(requestFor("rs:fit:320:240"), config);

    expect(parsed.options).toMatchObject({
      width: 320,
      height: 240,
      fit: "contain",
      format: "webp",
    });
    expect(parsed.canonicalOptions).toBe("w:320/h:240/rt:fit/g:ce/rot:0/filter:none/f:webp");
  });

  it("maps size shorthand without changing resizing type", () => {
    const parsed = parseImageRequest(requestFor("s:320:240/rt:force"), config);

    expect(parsed.options).toMatchObject({ width: 320, height: 240, fit: "fill" });
    expect(parsed.canonicalOptions).toBe("w:320/h:240/rt:force/g:ce/rot:0/filter:none/f:webp");
  });

  it("canonicalizes equivalent option ordering and aliases", () => {
    const first = parseImageRequest(requestFor("w:300/h:200/rt:fill"), config);
    const second = parseImageRequest(requestFor("resizing_type:fill/height:200/width:300"), config);

    expect(first.canonicalIdentity).toBe(second.canonicalIdentity);
  });

  it("parses new supported aliases and canonicalizes them deterministically", () => {
    const first = parseImageRequest(
      requestFor(
        "resize:fill:300:200/gravity:noea/dpr:2/filter:grayscale/cachebuster:v1/expires:4102444800",
      ),
      config,
    );
    const second = parseImageRequest(
      requestFor("exp:4102444800/cb:v1/g:noea/filter:grayscale/dpr:2/rs:fill:300:200"),
      config,
    );

    expect(first.options).toMatchObject({
      width: 300,
      height: 200,
      dpr: 2,
      fit: "cover",
      gravity: "noea",
      filter: "grayscale",
      cachebuster: "v1",
      expires: 4102444800,
    });
    expect(first.canonicalOptions).toBe(
      "w:300/h:200/dpr:2/rt:fill/g:noea/rot:0/filter:grayscale/f:webp/cb:v1/exp:4102444800",
    );
    expect(first.canonicalIdentity).toBe(second.canonicalIdentity);
  });

  it("canonicalizes direct filter aliases to filter names", () => {
    const grayscale = parseImageRequest(requestFor("w:100/grayscale:1"), config);
    const sepia = parseImageRequest(requestFor("w:100/sepia:1"), config);

    expect(grayscale.canonicalOptions).toContain("filter:grayscale");
    expect(sepia.canonicalOptions).toContain("filter:sepia");
  });

  it("keeps dpr and cachebuster as distinct canonical identity inputs", () => {
    const base = parseImageRequest(requestFor("w:100/dpr:1"), config);
    const retina = parseImageRequest(requestFor("w:100/dpr:2"), config);
    const busted = parseImageRequest(requestFor("w:100/cachebuster:v2"), config);

    expect(base.canonicalIdentity).not.toBe(retina.canonicalIdentity);
    expect(base.canonicalIdentity).not.toBe(busted.canonicalIdentity);
  });

  it("rejects invalid new option values", () => {
    expect(() => parseImageRequest(requestFor("w:100/g:smart"), config)).toThrow(/Invalid gravity/);
    expect(() => parseImageRequest(requestFor("w:100/dpr:5"), config)).toThrow(/dpr/);
    expect(() =>
      parseImageRequest(requestFor("w:100/dpr:2"), { ...config, maxOutputWidth: 150 }),
    ).toThrow(/multiplied by dpr/);
    expect(() => parseImageRequest(requestFor("w:100/filter:vignette"), config)).toThrow(
      /Invalid filter/,
    );
    expect(() => parseImageRequest(requestFor("w:100/cachebuster:bad*value"), config)).toThrow(
      /cachebuster/,
    );
    expect(() => parseImageRequest(requestFor("w:100/expires:1.5"), config)).toThrow(/expires/);
  });

  it("rejects duplicate new semantic options", () => {
    expect(() => parseImageRequest(requestFor("w:100/gravity:ce/g:no"), config)).toThrow(
      /Duplicate option/,
    );
    expect(() => parseImageRequest(requestFor("w:100/filter:none/grayscale:1"), config)).toThrow(
      /Duplicate option/,
    );
    expect(() => parseImageRequest(requestFor("w:100/cachebuster:v1/cb:v2"), config)).toThrow(
      /Duplicate option/,
    );
  });

  it("accepts plain source marker URLs with @ extension", () => {
    const parsed = parseImageRequest(
      new Request(
        "http://localhost:8787/unsigned/w:320/plain/https://posterly.9vil.app/feature-graphic.png@webp",
      ),
      config,
    );

    expect(parsed.sourceUrl.href).toBe("https://posterly.9vil.app/feature-graphic.png");
    expect(parsed.encodedSource).toBe(
      base64UrlEncode("https://posterly.9vil.app/feature-graphic.png"),
    );
    expect(parsed.canonicalIdentity).toBe(
      `w:320/rt:fit/g:ce/rot:0/filter:none/f:webp/${parsed.encodedSource}`,
    );
  });

  it("accepts plain source marker URLs without processing options", () => {
    const parsed = parseImageRequest(
      new Request(
        "https://proxy.example/unsigned/plain/https://posterly.9vil.app/feature-graphic.png",
      ),
      config,
    );

    expect(parsed.sourceUrl.href).toBe("https://posterly.9vil.app/feature-graphic.png");
    expect(parsed.options).toMatchObject({
      fit: "contain",
      gravity: "ce",
      rotate: 0,
      filter: "none",
      format: "source",
    });
    expect(parsed.canonicalIdentity).toBe(
      `rt:fit/g:ce/rot:0/filter:none/f:source/${parsed.encodedSource}`,
    );
  });

  it("accepts encoded source URLs split across path segments", () => {
    const encoded = base64UrlEncode("https://images.example/cat.jpg");
    const split = `${encoded.slice(0, 8)}/${encoded.slice(8, 20)}/${encoded.slice(20)}`;
    const parsed = parseImageRequest(
      new Request(`https://proxy.example/unsigned/w:320/${split}.webp`),
      config,
    );

    expect(parsed.sourceUrl.href).toBe("https://images.example/cat.jpg");
    expect(parsed.encodedSource).toBe(encoded);
  });

  it("accepts format processing option without source extension", () => {
    const parsed = parseImageRequest(
      new Request(
        `https://proxy.example/unsigned/w:320/f:png/${base64UrlEncode("https://images.example/cat.jpg")}`,
      ),
      config,
    );

    expect(parsed.options.format).toBe("png");
  });

  it("accepts imgproxy-style JPEG quality-only delivery URLs", () => {
    const source = "https://images.example/cat.jpg";
    const parsed = parseImageRequest(
      new Request(`https://proxy.example/insecure/q:85/${base64UrlEncode(source)}.jpg`),
      config,
    );

    expect(parsed.signature).toBe("insecure");
    expect(parsed.sourceUrl.href).toBe(source);
    expect(parsed.options).toMatchObject({ format: "jpeg", quality: 85 });
    expect(parsed.canonicalOptions).toBe("rt:fit/g:ce/rot:0/filter:none/f:jpeg/q:85");
  });

  it("rejects WebP quality options because the current encoder cannot apply them", () => {
    const source = "https://images.example/cat.jpg";

    expect(() =>
      parseImageRequest(
        new Request(`https://proxy.example/insecure/q:85/${base64UrlEncode(source)}`),
        config,
      ),
    ).toThrow(/Quality is supported only for jpeg/);
    expect(() =>
      parseImageRequest(
        new Request(`https://proxy.example/insecure/q:85/${base64UrlEncode(source)}.webp`),
        config,
      ),
    ).toThrow(/Quality is supported only for jpeg/);
  });

  it("rejects comma-separated key_value options", () => {
    expect(() => parseImageRequest(requestFor("w_320,fmt_webp"), config)).toThrow(
      /Expected \/<signature>\/<processing-options>\/<source-url>/,
    );
  });

  it("rejects invalid dimensions", () => {
    expect(() => parseImageRequest(requestFor("w:1001"), config)).toThrow(ProxyError);
  });

  it("rejects duplicate semantic options", () => {
    expect(() => parseImageRequest(requestFor("w:320/width:640"), config)).toThrow(
      /Duplicate option/,
    );
  });

  it("parses watermark options and canonicalizes aliases", () => {
    const encodedWatermark = base64UrlEncode("https://watermarks.example/logo.png");
    const first = parseImageRequest(
      requestFor(`wm:0.5:noea:12:8:0.2/wmu:${encodedWatermark}/w:100`),
      config,
    );
    const second = parseImageRequest(
      requestFor(`watermark:0.5:noea:12:8:0.2/watermark_url:${encodedWatermark}/width:100`),
      config,
    );

    expect(first.options.watermark).toMatchObject({
      opacity: 0.5,
      position: "noea",
      xOffset: 12,
      yOffset: 8,
      scale: 0.2,
      sourceMode: "request",
    });
    expect(first.options.watermark?.url?.href).toBe("https://watermarks.example/logo.png");
    expect(first.canonicalIdentity).toBe(second.canonicalIdentity);
    expect(first.canonicalOptions).toContain(`wm:0.5:noea:12:8:0.2/wmu:${encodedWatermark}`);
  });

  it("uses deterministic static watermark defaults", () => {
    const parsed = parseImageRequest(requestFor("wm:/w:100"), config);

    expect(parsed.options.watermark).toMatchObject({
      opacity: 1,
      position: "soea",
      xOffset: 10,
      yOffset: 10,
      scale: 0,
      sourceMode: "static",
    });
    expect(parsed.canonicalOptions).toContain("wm:1:soea:10:10:0");
  });

  it("rejects invalid watermark values and encoded URLs", () => {
    expect(() => parseImageRequest(requestFor("wm:2:noea:0:0:0.1/w:100"), config)).toThrow(
      /watermark opacity/,
    );
    expect(() => parseImageRequest(requestFor("wm:0.5:bad:0:0:0.1/w:100"), config)).toThrow(
      /watermark position/,
    );
    expect(() => parseImageRequest(requestFor("wm:0.5:noea:-1:0:0.1/w:100"), config)).toThrow(
      /watermark x offset/,
    );
    expect(() => parseImageRequest(requestFor("wmu:not-base64/w:100"), config)).toThrow(
      /Watermark URL/,
    );
  });

  it("rejects duplicate and unsupported advanced watermark options", () => {
    expect(() =>
      parseImageRequest(requestFor("wm:1:ce:0:0:0/watermark:1:ce:0:0:0/w:100"), config),
    ).toThrow(/Duplicate option/);
    expect(() => parseImageRequest(requestFor("wmt:hello/w:100"), config)).toThrow(
      /Unsupported imgproxy option/,
    );
  });

  it("rejects unsupported fit-like imgproxy behavior", () => {
    expect(() => parseImageRequest(requestFor("rs:fit:320:240:1"), config)).toThrow(
      /enlarge and extend behavior is not supported/,
    );
  });

  it("rejects malformed imgproxy tokens", () => {
    expect(() => parseImageRequest(requestFor("w:/f:webp"), config)).toThrow(
      /Invalid argument count/,
    );
  });

  it("rejects unsupported quality combinations", () => {
    expect(() =>
      parseImageRequest(requestFor("w:100/q:90", "https://images.example/cat.jpg", "png"), config),
    ).toThrow(/Quality is supported only/);
  });

  it("canonicalizes parsed option objects", () => {
    expect(
      canonicalizeOptions({
        width: 120,
        fit: "inside",
        gravity: "ce",
        rotate: 0,
        filter: "none",
        format: "webp",
      }),
    ).toBe("w:120/rt:auto/g:ce/rot:0/filter:none/f:webp");
  });
});
