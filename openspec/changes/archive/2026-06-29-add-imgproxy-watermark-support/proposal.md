## Why

The Worker currently rejects watermark options even though the underlying Photon package exposes image composition primitives. Supporting imgproxy-style watermarking enables migration of branded image pipelines that need deterministic edge transforms, signed URLs, and cache-safe derivatives.

## What Changes

- Add imgproxy-style `wm`/`watermark` parsing for opacity, position, offsets, and scale.
- Add `wmu`/`watermark_url` support for per-request watermark image URLs encoded with base64url.
- Add a configured static watermark source for requests that use `wm` without `wmu`.
- Fetch watermark images with the same safety controls used for source images, including URL validation, redirects, timeout, content-type checks, and byte limits.
- Apply watermarks after the base image has been resized, rotated, and filtered, before output encoding.
- Include watermark options and watermark source identity in canonical signing/cache identity.
- Document supported, partially supported, and intentionally unsupported imgproxy watermark features.

## Capabilities

### New Capabilities

- `watermark-transformations`: Covers imgproxy-style watermark request parsing, secure watermark asset resolution, deterministic canonicalization, and Photon-backed overlay behavior.

### Modified Capabilities

- `edge-image-proxy`: Extends the existing image proxy endpoint, canonical parsing, secure fetching, Photon-backed transformations, edge caching, operational configuration, and compatibility documentation to include supported watermark behavior.

## Impact

- Affected code: `src/types.ts`, `src/config.ts`, `src/request.ts`, `src/fetcher.ts`, `src/pipeline.ts`, `src/transformer.ts`, `worker-configuration.d.ts`.
- Affected tests: request parsing, signing identity, cache key derivation, pipeline fetch sequencing, fetch safety, and transformer output tests.
- Affected docs/specs: README processing options, environment variables, signed URL canonical order, imgproxy compatibility, and OpenSpec requirements.
- External dependencies: continues using `@cf-wasm/photon`; no new runtime dependency is expected unless Photon cannot support required alpha/overlay operations directly.
