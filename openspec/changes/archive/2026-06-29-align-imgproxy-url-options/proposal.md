## Why

The current URL option syntax is inspired by imgproxy but not compatible enough for users to migrate existing imgproxy URLs by only changing the base URL. Aligning option parsing and canonicalization with imgproxy as closely as the Worker feature set allows reduces migration friction and makes this proxy easier to adopt as a drop-in replacement for supported transformations.

## What Changes

- Add imgproxy-style processing option path parsing, including colon-separated option arguments and slash-separated option segments where supported.
- Preserve existing safe Worker constraints while mapping imgproxy option names and aliases to the current transformation model where possible.
- Keep unsupported imgproxy options explicit and deterministic with validation errors rather than silently ignoring behavior-changing options.
- Update canonicalization, signing, cache identity, tests, and documentation so imgproxy-compatible URLs produce stable equivalent identities.
- Keep imgproxy-style slash-separated option format only; comma-separated `key_value` URLs are intentionally rejected and should be rewritten during migration.

## Capabilities

### New Capabilities

- `imgproxy-compatible-url-options`: Defines supported imgproxy-compatible URL option parsing, validation, canonicalization, signing, caching, and migration behavior.

### Modified Capabilities

## Impact

- Request parser and option validation logic in `src/`.
- Canonical option identity used by signatures and cache keys.
- Tests for parsing, invalid options, canonical equivalence, signing, and integration paths.
- README URL format, option reference, examples, signed URL generation guidance, and imgproxy compatibility matrix.
