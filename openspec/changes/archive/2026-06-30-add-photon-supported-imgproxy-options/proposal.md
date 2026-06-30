## Why

The proxy already implements a useful imgproxy-compatible subset, but several high-value imgproxy options remain deferred even though they can be implemented with the Photon primitives and request/canonicalization infrastructure already present in this project. Adding these options improves migration compatibility and production usability without introducing unsupported encoders, text rendering, animation handling, or ML-based processing.

## What Changes

- Add imgproxy-style `gravity` / `g` support for `resize:fill` / `resizing_type:fill` crop placement using Photon `crop`.
- Add `dpr` support to scale requested output dimensions for retina/responsive image use while enforcing existing max output limits.
- Add parser and documentation support for Photon-backed filter options already represented by the transformer, including `filter:<name>` and direct grayscale/sepia aliases where appropriate.
- Add `cachebuster` / `cb` support as a canonical identity input that affects signing and cache keys without changing pixels.
- Add signed URL expiration via `expires` / `exp`, rejecting expired requests before source or watermark fetches.
- Keep explicitly unsupported features out of scope when they require new non-Photon dependencies or major subsystems: AVIF encoding, text watermark rendering, animated output preservation, smart/object-detection crop, video/PDF/SVG processing, and advanced watermark tiling/shadow/path semantics.

## Capabilities

### New Capabilities

### Modified Capabilities

- `edge-image-proxy`: Extend the existing transformation, canonical parsing, signed URL, cache behavior, and compatibility documentation requirements for Photon-supported imgproxy options.

## Impact

- Affected code: `src/request.ts`, `src/types.ts`, `src/transformer.ts`, `src/pipeline.ts`, `src/cache.ts` or signing-adjacent canonical identity flow as needed, and tests under `test/`.
- Affected API: deterministic image URL option parsing and canonical identity generation gain `gravity`, `dpr`, `filter`, `cachebuster`, and `expires` inputs.
- Dependencies: no new runtime dependency is expected; implementation should use existing `@cf-wasm/photon` primitives and local validation logic.
- Documentation: update README supported options and compatibility matrix to reflect newly supported and still-deferred features.
