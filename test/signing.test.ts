import { describe, expect, it } from "vitest";

import { base64UrlEncode } from "../src/encoding";
import { loadConfig } from "../src/config";
import { parseImageRequest } from "../src/request";
import { signCanonicalIdentity, verifySignature } from "../src/signing";
import type { AppConfig } from "../src/types";

const baseConfig: AppConfig = {
  signingMode: "required",
  signingSecret: "secret",
  allowedSourceHosts: [],
  allowedWatermarkHosts: [],
  cacheTtlSeconds: 3600,
  maxInputBytes: 1024,
  maxOutputWidth: 1000,
  maxOutputHeight: 1000,
  maxRedirects: 2,
  fetchTimeoutMs: 1000,
};

function imageRequest(signature: string) {
  return parseImageRequest(
    new Request(
      `https://proxy.example/${signature}/w:100/${base64UrlEncode("https://images.example/cat.jpg")}.webp`,
    ),
    baseConfig,
  );
}

describe("signing", () => {
  it("accepts valid HMAC signatures", async () => {
    const unsigned = imageRequest("placeholder");
    const signature = await signCanonicalIdentity(unsigned.canonicalIdentity, "secret");
    await expect(verifySignature(imageRequest(signature), baseConfig)).resolves.toBeUndefined();
  });

  it("rejects invalid signatures before fetch", async () => {
    await expect(verifySignature(imageRequest("invalid"), baseConfig)).rejects.toThrow(
      /signature is invalid/,
    );
  });

  it("allows explicit unsigned development requests", async () => {
    const { signingSecret: _signingSecret, ...developmentConfig } = baseConfig;

    await expect(
      verifySignature(imageRequest("unsigned"), {
        ...developmentConfig,
        signingMode: "development",
      }),
    ).resolves.toBeUndefined();
  });

  it("allows common imgproxy unsigned aliases when signing is not required", async () => {
    const { signingSecret: _signingSecret, ...developmentConfig } = baseConfig;

    for (const alias of ["unsafe", "insecure", "_"]) {
      await expect(
        verifySignature(imageRequest(alias), {
          ...developmentConfig,
          signingMode: "optional",
        }),
      ).resolves.toBeUndefined();
    }
  });

  it("does not treat unsigned aliases as valid when signing is required", async () => {
    for (const alias of ["unsigned", "unsafe", "insecure", "_"]) {
      await expect(verifySignature(imageRequest(alias), baseConfig)).rejects.toThrow(
        /signature is invalid/,
      );
    }
  });

  it("fails safely when required signing lacks a secret", () => {
    expect(() => loadConfig({ SIGNING_MODE: "required" })).toThrow(/SIGNING_SECRET/);
  });
});
