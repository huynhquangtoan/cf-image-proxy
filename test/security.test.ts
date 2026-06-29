import { describe, expect, it } from "vitest";

import { validateSourceUrl } from "../src/security";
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

describe("source URL security", () => {
  it("accepts safe http and https URLs", () => {
    expect(() =>
      validateSourceUrl(new URL("https://images.example/cat.jpg"), config),
    ).not.toThrow();
  });

  it("rejects unsupported protocols", () => {
    expect(() => validateSourceUrl(new URL("file:///etc/passwd"), config)).toThrow(/http or https/);
  });

  it("rejects embedded credentials", () => {
    expect(() =>
      validateSourceUrl(new URL("https://user:pass@images.example/cat.jpg"), config),
    ).toThrow(/credentials/);
  });

  it("rejects local and private destinations", () => {
    for (const url of [
      "http://localhost/a",
      "http://127.0.0.1/a",
      "http://10.0.0.1/a",
      "http://172.16.0.1/a",
      "http://192.168.1.2/a",
    ]) {
      expect(() => validateSourceUrl(new URL(url), config)).toThrow(/host is not allowed/);
    }
  });

  it("enforces configured host allowlists", () => {
    const allowlisted = { ...config, allowedSourceHosts: ["images.example"] };

    expect(() =>
      validateSourceUrl(new URL("https://cdn.images.example/cat.jpg"), allowlisted),
    ).not.toThrow();
    expect(() => validateSourceUrl(new URL("https://evil.example/cat.jpg"), allowlisted)).toThrow(
      /allowlist/,
    );
  });

  it("accepts wildcard host allowlists while still rejecting unsafe hosts", () => {
    const wildcard = { ...config, allowedSourceHosts: ["*"] };

    expect(() =>
      validateSourceUrl(new URL("https://images.example/cat.jpg"), wildcard),
    ).not.toThrow();
    expect(() => validateSourceUrl(new URL("http://192.168.1.2/cat.jpg"), wildcard)).toThrow(
      /host is not allowed/,
    );
  });
});
