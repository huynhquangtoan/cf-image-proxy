## Context

The current Worker accepts imgproxy-style slash-separated options, canonicalizes them in `src/request.ts`, verifies signatures over the canonical identity, fetches one source image with safety checks, transforms it with `@cf-wasm/photon`, and caches successful outputs. Watermark options are currently treated as unsupported even though `@cf-wasm/photon@0.3.6` exports a `watermark` composition function.

This change adds watermarking across request parsing, canonical identity, secure asset fetching, and transformation. It must preserve the project's current safety posture: unsupported options fail explicitly, invalid signatures fail before network fetches, unsafe URLs are rejected, and cache keys must vary for every behavior-changing option.

## Goals / Non-Goals

**Goals:**

- Support `wm`/`watermark` with imgproxy-style arguments for opacity, position, offsets, and scale.
- Support both a configured static watermark URL and per-request `wmu`/`watermark_url` overrides.
- Fetch watermark images through the same validation and limit model as source images.
- Include watermark parameters and watermark source identity in canonical signing/cache identity.
- Apply watermark composition after base image resize/crop/rotation/filter and before final encoding.
- Document partial compatibility and unsupported advanced watermark features.

**Non-Goals:**

- Implement imgproxy Pro-only text watermarking, shadow effects, chessboard tiling, or font/Pango behavior.
- Preserve animation frames when watermarking animated GIF/WebP inputs.
- Guarantee byte-for-byte parity with imgproxy for scale and relative offset edge cases without golden tests against imgproxy.
- Add a new image processing dependency unless Photon proves insufficient for required overlay behavior.

## Decisions

### Represent watermark options as structured transform data

`TransformOptions` will gain an optional `watermark` object rather than spreading watermark fields across top-level options. This keeps parsing and transformation cohesive and avoids collisions with base image options.

Alternative considered: keep raw option strings until transformation. That would make canonicalization and validation harder, and would push request grammar concerns into the transformer.

### Canonicalize all watermark-affecting inputs

Canonical options will include normalized `wm` arguments and a normalized watermark source identity when `wmu` is present. A static configured watermark does not need to include the full configured URL in each request, but the README should warn operators to purge cache or version the URL when static watermark content changes.

Alternative considered: leave watermark source out of canonical identity. That risks serving the wrong cached derivative for different per-request watermark URLs.

### Use source-fetch safety for watermark assets

Watermark images are network inputs and will be validated like source images: protocol restrictions, credentials rejection, private/local address checks, allowlist enforcement, redirect limits, timeout, accepted image content-types, and byte-size caps.

Alternative considered: allow arbitrary watermark URLs because they are overlays rather than source content. This has the same SSRF risk as arbitrary source fetching and is not acceptable.

### Apply watermark after base image processing

The overlay will run after resize/crop, rotation, and filters so watermark position and scale are relative to the final processed output. This matches the imgproxy wording that watermark is placed on the processed image and gives deterministic output dimensions for placement calculations.

Alternative considered: overlay before resize/rotation. That would make offsets hard to reason about and could distort the watermark during subsequent transforms.

### Implement closest practical compatibility first

The implementation will support the nine anchor positions (`ce`, `no`, `so`, `ea`, `we`, `noea`, `nowe`, `soea`, `sowe`), opacity, absolute offsets, relative offsets where practical, and width-relative scaling. Unsupported features such as `ch`, `wmt`, `wmsh`, and possibly advanced `wms`/rotation behavior will be rejected explicitly and documented.

Alternative considered: wait for exact imgproxy parity before shipping. That would block useful static/logo watermark use cases and conflicts with the project's existing supported-subset model.

## Risks / Trade-offs

- Photon overlay may not apply opacity directly → adjust watermark alpha pixels before composition or document/limit opacity if direct pixel mutation is not viable.
- Exact imgproxy scale semantics are ambiguous without golden tests → implement a deterministic width-relative scale and document the compatibility caveat.
- Static watermark content can change without changing URL → recommend versioned `WATERMARK_URL` values or cache purge after updates.
- Per-request `wmu` adds a second network fetch → keep fetch order after signature/cache validation and apply strict limits.
- Tiling repeat can be expensive for large outputs → either cap tile count or reject `re` until safe implementation is proven.

## Migration Plan

1. Add parser/types/config support behind normal request validation.
2. Add secure watermark fetch and transformer overlay support.
3. Update tests for parsing, signing, caching, fetch safety, and output transformation.
4. Update README compatibility tables and env var documentation.
5. Deploy normally; existing URLs without watermark options keep their canonical identity and behavior.

Rollback is removing use of watermark options at the caller level or reverting this change. Existing non-watermark routes are not expected to be affected.

## Open Questions

- Whether `re` repeat tiling can be implemented safely in the first pass without excessive CPU/memory use.
- Whether `@cf-wasm/photon` exposes enough pixel mutation APIs for opacity adjustment in Workers, or whether raw bytes must be manipulated before creating the watermark image.
