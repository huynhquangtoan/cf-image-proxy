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

function verticalFixtureImage(): SourceImage {
  const image = new PhotonImage(
    new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]),
    1,
    3,
  );
  const bytes = image.get_bytes();
  image.free();
  return {
    bytes,
    contentType: "image/png",
    finalUrl: "https://images.example/vertical.png",
  };
}

function imageInfo(bytes: Uint8Array): { width: number; height: number; pixels: Uint8Array } {
  const image = PhotonImage.new_from_byteslice(bytes);
  try {
    return {
      width: image.get_width(),
      height: image.get_height(),
      pixels: image.get_raw_pixels(),
    };
  } finally {
    image.free();
  }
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
  gravity: "ce",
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

  it("applies DPR-scaled output dimensions", () => {
    const output = transformImage(fixtureImage(), { ...baseOptions, width: 2, dpr: 2 });
    const decoded = imageInfo(output.bytes);

    expect(decoded.width).toBe(4);
    expect(decoded.height).toBe(2);
  });

  it("uses gravity when cropping fill resize output", () => {
    const north = transformImage(verticalFixtureImage(), {
      ...baseOptions,
      width: 1,
      height: 1,
      fit: "cover",
      gravity: "no",
    });
    const south = transformImage(verticalFixtureImage(), {
      ...baseOptions,
      width: 1,
      height: 1,
      fit: "cover",
      gravity: "so",
    });

    expect(Array.from(imageInfo(north.bytes).pixels.slice(0, 4))).toEqual([255, 0, 0, 255]);
    expect(Array.from(imageInfo(south.bytes).pixels.slice(0, 4))).toEqual([0, 0, 255, 255]);
  });

  it("does not let identity-only options change pixel-transforming behavior", () => {
    const base = transformImage(fixtureImage(), { ...baseOptions, width: 1 });
    const identityOnly = transformImage(fixtureImage(), {
      ...baseOptions,
      width: 1,
      cachebuster: "v1",
      expires: 4102444800,
    });

    expect(Array.from(identityOnly.bytes)).toEqual(Array.from(base.bytes));
  });

  it("applies rotation", () => {
    const output = transformImage(fixtureImage(), { ...baseOptions, rotate: 90, format: "jpeg" });

    expect(output.contentType).toBe("image/jpeg");
    expect(output.bytes.byteLength).toBeGreaterThan(0);
  });

  it("applies JPEG quality during output encoding", () => {
    const lowQuality = transformImage(fixtureImage(), {
      ...baseOptions,
      format: "jpeg",
      quality: 20,
    });
    const highQuality = transformImage(fixtureImage(), {
      ...baseOptions,
      format: "jpeg",
      quality: 95,
    });

    expect(lowQuality.contentType).toBe("image/jpeg");
    expect(Array.from(lowQuality.bytes)).not.toEqual(Array.from(highQuality.bytes));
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
