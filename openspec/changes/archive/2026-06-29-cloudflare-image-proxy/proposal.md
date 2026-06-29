## Why

`imgproxy` is a strong model for secure on-demand image transformation, but its Go/libvips server architecture is not deployable as a Cloudflare Worker. This change introduces a Worker-native image proxy that preserves the useful URL-driven transformation idea while using WebAssembly image processing through `@cf-wasm/photon` and Cloudflare edge caching.

## What Changes

- Add a Cloudflare Worker image proxy that accepts a source image URL plus transformation options in a deterministic request format.
- Fetch remote source images safely with origin allowlists, response size limits, content-type checks, timeout handling, and SSRF-oriented URL validation.
- Process images on the edge using `@cf-wasm/photon` for MVP transformations such as resize, crop/fit, rotation, grayscale, blur/sharpen-style filters where supported, and output encoding to PNG or JPEG/WebP when supported by the runtime/library combination.
- Add signed URL support so production deployments can reject tampered transformation requests.
- Add cache-aware responses with stable cache keys, ETags or validator-friendly headers where practical, and configurable `Cache-Control` policies.
- Provide configuration through Worker environment variables and Wrangler bindings without requiring a standalone server or container.
- Document unsupported `imgproxy` features and explicitly scope the Worker implementation to a compatible subset rather than a full one-to-one port.

## Capabilities

### New Capabilities

- `edge-image-proxy`: Defines the Worker HTTP API, URL parsing, request validation, image fetching, transformation behavior, response formats, signing, caching, and operational constraints for the Cloudflare image proxy.

### Modified Capabilities

None.

## Impact

- Adds a TypeScript Cloudflare Worker application structure, Wrangler configuration, and deployment-oriented environment settings.
- Adds the `@cf-wasm/photon` dependency for WebAssembly-backed image manipulation.
- Introduces a public HTTP API for image transformation URLs and optional signed requests.
- Introduces security-sensitive fetch validation, transformation limits, and cache behavior that must be covered by tests.
- Establishes a compatibility matrix against selected `imgproxy` concepts while avoiding features that do not fit Worker CPU, memory, runtime, or dependency constraints.
