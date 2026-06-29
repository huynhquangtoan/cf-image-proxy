import { bytesToBase64Url } from "./encoding";
import { ProxyError } from "./errors";
import type { AppConfig, CanonicalImageRequest } from "./types";

export async function verifySignature(
  imageRequest: CanonicalImageRequest,
  config: AppConfig,
): Promise<void> {
  if (config.signingMode === "development" && imageRequest.signature === "unsigned") {
    return;
  }

  if (config.signingMode === "optional" && imageRequest.signature === "unsigned") {
    return;
  }

  if (!config.signingSecret) {
    throw new ProxyError(
      500,
      "missing_secret",
      "SIGNING_SECRET is required for signed image requests.",
    );
  }

  const expected = await signCanonicalIdentity(
    imageRequest.canonicalIdentity,
    config.signingSecret,
  );
  if (!timingSafeStringEqual(imageRequest.signature, expected)) {
    throw new ProxyError(403, "invalid_signature", "Image request signature is invalid.");
  }
}

export async function signCanonicalIdentity(
  canonicalIdentity: string,
  secret: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(canonicalIdentity),
  );
  return bytesToBase64Url(signature);
}

function timingSafeStringEqual(left: string, right: string): boolean {
  const leftBytes = new TextEncoder().encode(left);
  const rightBytes = new TextEncoder().encode(right);
  if (leftBytes.byteLength !== rightBytes.byteLength) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < leftBytes.byteLength; index += 1) {
    difference |= leftBytes[index]! ^ rightBytes[index]!;
  }
  return difference === 0;
}
