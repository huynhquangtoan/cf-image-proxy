## 1. Request Model and Configuration

- [x] 1.1 Add watermark-related types to `src/types.ts`, including positions, options, source mode, and optional watermark input for transformation.
- [x] 1.2 Add `WATERMARK_URL` and `ALLOWED_WATERMARK_HOSTS` to config parsing and generated Worker environment types.
- [x] 1.3 Decide and encode defaults for watermark opacity, position, offsets, and scale according to the supported imgproxy-style subset.

## 2. Parsing and Canonicalization

- [x] 2.1 Add accepted aliases for `wm`/`watermark` and `wmu`/`watermark_url` in `src/request.ts`.
- [x] 2.2 Parse `wm:%opacity:%position:%x_offset:%y_offset:%scale` with validation for argument count, numeric ranges, supported positions, offsets, and scale.
- [x] 2.3 Decode and validate `wmu`/`watermark_url` base64url URL syntax before storing it in transform options.
- [x] 2.4 Keep unsupported advanced watermark options explicitly rejected with clear unsupported-option errors.
- [x] 2.5 Include normalized watermark options and request-controlled watermark URL identity in `canonicalizeOptions`.

## 3. Secure Watermark Fetching

- [x] 3.1 Generalize or wrap `fetchSourceImage` so watermark assets use the same redirect, timeout, content-type, and byte-limit protections.
- [x] 3.2 Apply watermark host allowlist validation using `ALLOWED_WATERMARK_HOSTS`, with a documented fallback behavior if unset.
- [x] 3.3 Update `src/pipeline.ts` to resolve static versus per-request watermark URLs after signature/cache validation and before transformation.
- [x] 3.4 Ensure invalid signatures and cache hits do not fetch watermark assets.

## 4. Watermark Transformation

- [x] 4.1 Extend the transformer input contract to accept an optional fetched watermark image.
- [x] 4.2 Decode the watermark with Photon and resize it for supported non-zero scale while preserving aspect ratio.
- [x] 4.3 Implement opacity adjustment for watermark alpha where Photon/raw pixel APIs allow.
- [x] 4.4 Compute anchor coordinates for supported positions and offset modes relative to processed output dimensions.
- [x] 4.5 Overlay the watermark after base resize/crop/rotation/filter and before output encoding.
- [x] 4.6 Reject or safely cap repeat tiling if `re` cannot be implemented within Worker CPU/memory limits.

## 5. Tests

- [x] 5.1 Update request parsing tests for `wm`, `watermark`, `wmu`, canonical equivalence, invalid values, duplicates, and unsupported advanced options.
- [x] 5.2 Update signing and cache tests to prove watermark options and per-request watermark URLs affect canonical identity and cache keys.
- [x] 5.3 Add pipeline tests for static watermark fetch, per-request watermark fetch, invalid signature fetch ordering, cache-hit fetch avoidance, and unsafe watermark URL rejection.
- [x] 5.4 Add transformer tests for anchored placement, scale behavior, opacity behavior where testable, and decode/transform failure handling.
- [x] 5.5 Run `npm run typecheck`, `npm test`, and `npm run deploy:dry-run`.

## 6. Documentation and Spec Alignment

- [x] 6.1 Update `README.md` supported options, environment variables, signed URL canonical order, examples, and compatibility table.
- [x] 6.2 Document unsupported or partial imgproxy watermark features, including text, shadow, chessboard tiling, rotation, exact scale semantics, and animation preservation.
- [x] 6.3 Verify OpenSpec requirements remain aligned with the implemented behavior before archiving the change.
