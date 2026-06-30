## 1. Request Model and Parsing

- [x] 1.1 Add typed transform option fields for gravity, DPR, cachebuster, and expires in `src/types.ts`.
- [x] 1.2 Update option aliases in `src/request.ts` for `gravity`/`g`, `dpr`, `filter`, grayscale/sepia aliases where appropriate, `cachebuster`/`cb`, and `expires`/`exp`.
- [x] 1.3 Implement validation for supported gravity anchors, bounded DPR values, safe cachebuster values, supported filter names, and integer Unix expiration timestamps.
- [x] 1.4 Update canonicalization to emit new options in a deterministic order and preserve alias equivalence for signing and caching.
- [x] 1.5 Add request parsing tests for valid aliases, invalid values, duplicate options, canonical equivalence, and distinct canonical identities.

## 2. Transformation Behavior

- [x] 2.1 Update fill/crop coordinate calculation in `src/transformer.ts` to apply gravity anchors using the existing Photon `crop` flow.
- [x] 2.2 Apply DPR-scaled dimensions before resize/crop while enforcing configured maximum output dimensions.
- [x] 2.3 Ensure `cachebuster` and `expires` do not change pixel-transforming arguments passed to Photon.
- [x] 2.4 Add transformer tests for gravity crop placement and DPR-scaled output dimensions.

## 3. Pipeline, Signing, and Cache Behavior

- [x] 3.1 Reject expired requests in the pipeline before source or watermark fetches.
- [x] 3.2 Ensure new canonical fields participate in existing signature verification and cache key generation.
- [x] 3.3 Add pipeline/cache tests proving expired requests do not fetch assets, future expiration continues, cachebuster varies cache keys, and DPR varies cache keys.

## 4. Documentation and Compatibility

- [x] 4.1 Update README supported processing options with `gravity`, `dpr`, `filter`, `cachebuster`, and `expires` syntax and examples.
- [x] 4.2 Update signed URL generation documentation to include the new canonical option order.
- [x] 4.3 Update the imgproxy compatibility matrix to mark supported Photon-backed additions and keep non-Photon advanced features deferred or unsupported.

## 5. Validation

- [x] 5.1 Run formatting, typecheck, unit tests, and Worker dry-run validation.
- [x] 5.2 Fix any regressions introduced by the new options without expanding scope beyond Photon-supported or identity-only behavior.
