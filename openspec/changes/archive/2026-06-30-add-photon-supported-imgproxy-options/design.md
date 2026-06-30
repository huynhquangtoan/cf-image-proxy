## Context

The current Worker accepts imgproxy-style URLs, canonicalizes transformation options, verifies optional/required HMAC signatures, fetches safe source and watermark images, transforms them through `@cf-wasm/photon`, and caches successful derivatives. The transformer already uses Photon primitives for resize, crop, rotate, blur, sharpen, grayscale, sepia, watermark overlay, and PNG/JPEG/WebP output.

The change intentionally targets only options that are either backed by existing Photon primitives or require request/canonicalization logic without new image-processing dependencies. This keeps the implementation compatible with the Cloudflare Worker runtime and avoids expanding scope into AVIF encoding, text rendering, animation processing, ML crop detection, or advanced watermark layout.

## Goals / Non-Goals

**Goals:**

- Support imgproxy-style `gravity` / `g` for deterministic crop placement when `resizing_type:fill` or `resize:fill` crops an image.
- Support `dpr` as a bounded output dimension multiplier for high-density displays.
- Expose Photon-backed filter names consistently, including `filter:<name>` for `none`, `grayscale`, `sepia`, `blur`, and `sharpen`.
- Support `cachebuster` / `cb` as a canonical identity input that varies signatures and cache keys without changing transformed pixels.
- Support `expires` / `exp` as a signed URL expiration timestamp and reject expired requests before source or watermark fetches.
- Keep option ordering, aliases, signatures, and cache keys deterministic.

**Non-Goals:**

- No AVIF output or additional image encoder dependency.
- No animated GIF/WebP frame preservation.
- No text watermark rendering, font/Pango compatibility, watermark shadows, watermark tiling, or arbitrary watermark paths.
- No smart crop, face detection, object detection, video/PDF/SVG processing, or Workers AI integration.
- No change to the existing HMAC algorithm beyond including new canonical option fields.

## Decisions

### Use existing Photon primitives only for pixel-changing features

`gravity` will reuse the existing resize + Photon `crop` flow. Instead of center crop coordinates, the transformer will compute crop origin from the selected gravity anchor. `dpr` will scale requested dimensions before resize/crop, so the transformer still uses the existing Photon `resize` and `crop` calls.

Alternative considered: implement broader imgproxy options such as `extend`/`background`, `flip`, or AVIF now. These are deferred because `extend` and `flip` would require custom raw pixel composition or additional helper APIs, and AVIF requires an encoder that is not currently used by the project.

### Store all behavior-changing request inputs in typed transform options

Add typed fields for gravity, dpr, cachebuster, and expires to `TransformOptions`. Canonicalization will emit stable segments in a fixed order so equivalent aliases and orderings produce the same identity. Suggested canonical order extends the current order as: `w,h,dpr,rt,g,rot,filter,f,q,wm,wmu,cb,exp`.

Alternative considered: leave cachebuster and expires outside `TransformOptions`. Keeping them in the parsed canonical request model avoids split-brain signing/cache behavior and makes test coverage simpler.

### Treat `cachebuster` as identity-only, not pixel-changing

`cachebuster` / `cb` will participate in canonical identity, HMAC verification, and cache key generation. It will not affect source fetch, transformation options passed to Photon, or response headers unless documentation examples mention it.

Alternative considered: append cachebuster to origin source URL. That would alter source fetch semantics and create SSRF/allowlist surprises, so it is rejected.

### Validate `expires` before network access

`expires` / `exp` will be parsed as an integer Unix timestamp in seconds and included in the canonical identity. The pipeline will reject expired requests before source and watermark validation/fetch. Expiration should be meaningful for both optional and required signing modes, but it is most valuable when signatures are enforced.

Alternative considered: only enforce expiration in `SIGNING_MODE=required`. Enforcing whenever present is safer and prevents stale optional signed URLs from being accepted unintentionally.

### Keep unsupported advanced options explicitly rejected

Options that remain unsupported should continue returning explicit 4xx errors before fetch. This preserves the current fail-fast behavior and avoids silently accepting imgproxy URLs with different semantics.

## Risks / Trade-offs

- Crop semantics may not exactly match every imgproxy gravity edge case → Use documented compass anchors first and add focused tests for each supported anchor.
- `dpr` can cause unexpectedly large output dimensions → Enforce configured max dimensions after applying DPR and document accepted range.
- `expires` requires a reliable notion of current time in tests and runtime → Use `Date.now()` through a small helper or injectable path in tests.
- Adding `filter:<name>` may conflict with the existing unsupported `filter` entry → Update parsing intentionally and keep unknown filter values as validation errors.
- Cache keys will change for URLs using new canonical options → This is expected for new functionality and does not affect existing URLs without those options.
