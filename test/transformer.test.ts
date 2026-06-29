import { PhotonImage } from "@cf-wasm/photon/node";
import { describe, expect, it } from "vitest";

import { transformImage } from "../src/transformer";
import type { SourceImage, TransformOptions } from "../src/types";

function fixtureImage(): SourceImage {
  const image = new PhotonImage(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]), 2, 1);
  const bytes = image.get_bytes();
  image.free();
  return {
    bytes,
    contentType: "image/png",
    finalUrl: "https://images.example/fixture.png",
  };
}

function watermarkImage(): SourceImage {
  const image = new PhotonImage(new Uint8Array([0, 0, 255, 255]), 1, 1);
  const bytes = image.get_bytes();
  image.free();
  return {
    bytes,
    contentType: "image/png",
    finalUrl: "https://watermarks.example/logo.png",
  };
}

const baseOptions: TransformOptions = {
  fit: "contain",
  rotate: 0,
  filter: "none",
  format: "png",
};

describe("transformer", () => {
  it("resizes images and returns the requested content type", () => {
    const output = transformImage(fixtureImage(), { ...baseOptions, width: 1 });

    expect(output.contentType).toBe("image/png");
    expect(output.bytes.byteLength).toBeGreaterThan(0);
  });

  it("applies rotation", () => {
    const output = transformImage(fixtureImage(), { ...baseOptions, rotate: 90, format: "jpeg" });

    expect(output.contentType).toBe("image/jpeg");
    expect(output.bytes.byteLength).toBeGreaterThan(0);
  });

  it("applies filters", () => {
    const output = transformImage(fixtureImage(), {
      ...baseOptions,
      filter: "grayscale",
      format: "webp",
    });

    expect(output.contentType).toBe("image/webp");
    expect(output.bytes.byteLength).toBeGreaterThan(0);
  });

  it("applies anchored watermarks with scale and opacity", () => {
    const output = transformImage(
      fixtureImage(),
      {
        ...baseOptions,
        watermark: {
          opacity: 0.5,
          position: "ce",
          xOffset: 0,
          yOffset: 0,
          scale: 0.5,
          sourceMode: "request",
          url: new URL("https://watermarks.example/logo.png"),
        },
      },
      watermarkImage(),
    );

    expect(output.contentType).toBe("image/png");
    expect(output.bytes.byteLength).toBeGreaterThan(0);
  });

  it("rejects watermark transforms without a fetched watermark image", () => {
    expect(() =>
      transformImage(fixtureImage(), {
        ...baseOptions,
        watermark: {
          opacity: 1,
          position: "ce",
          xOffset: 0,
          yOffset: 0,
          scale: 0,
          sourceMode: "static",
        },
      }),
    ).toThrow(/Watermark image was not provided/);
  });

  it("maps decode failures to safe errors", () => {
    expect(() =>
      transformImage(
        {
          bytes: new Uint8Array([1, 2, 3]),
          contentType: "image/png",
          finalUrl: "https://images.example/bad.png",
        },
        baseOptions,
      ),
    ).toThrow(/could not be decoded/);
  });
});
