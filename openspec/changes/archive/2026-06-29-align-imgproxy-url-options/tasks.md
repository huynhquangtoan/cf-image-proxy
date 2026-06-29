## 1. Parser Grammar and Source Routing

- [x] 1.1 Refactor request parsing to separate route extraction, option grammar parsing, semantic validation, and source URL decoding.
- [x] 1.2 Add imgproxy-style slash-separated option segment parsing with colon-separated arguments.
- [x] 1.3 Remove comma-separated `key_value` option parsing so only imgproxy-style URLs are accepted.
- [x] 1.4 Add support for imgproxy-style source markers, including `plain/<absolute-url>` and encoded terminal source URLs.

## 2. Option Mapping and Validation

- [x] 2.1 Define supported imgproxy option aliases for width, height, resize, format, quality, rotation, and filters.
- [x] 2.2 Map `rs:<type>:<width>:<height>` and supported resize aliases to existing fit, width, and height transform options.
- [x] 2.3 Map supported output format, quality, rotation, and filter options to `TransformOptions`.
- [x] 2.4 Reject duplicate semantic options with `invalid_option` errors.
- [x] 2.5 Reject unsupported behavior-changing imgproxy options with `unsupported_option` errors before source fetching.
- [x] 2.6 Keep existing bounds and format-specific validation for dimensions, quality, rotation, and output formats.

## 3. Canonical Identity, Signing, and Cache

- [x] 3.1 Update canonical option generation to normalize equivalent imgproxy-style alias and order-varied option forms.
- [x] 3.2 Ensure signature verification uses the normalized canonical identity.
- [x] 3.3 Ensure cache keys use the normalized canonical identity so equivalent URLs share cache entries.
- [x] 3.4 Document migration considerations for signed URLs and removed comma-separated URL support.

## 4. Tests

- [x] 4.1 Add parser tests for imgproxy-style width, height, resize, format, quality, rotation, and filter options.
- [x] 4.2 Add tests proving comma-separated options are rejected.
- [x] 4.3 Add canonical equivalence tests for option order and alias spelling.
- [x] 4.4 Add source marker tests for `plain/<url>` and encoded source URL forms.
- [x] 4.5 Add validation tests for duplicates, malformed tokens, unsupported options, out-of-range values, and unsupported quality/format combinations.
- [x] 4.6 Add integration or signing tests proving normalized identities are used before source fetch, signature verification, and cache key generation.

## 5. Documentation and Verification

- [x] 5.1 Update README URL format documentation with imgproxy-style examples and migration guidance for base URL replacement.
- [x] 5.2 Update the option reference to list supported imgproxy-compatible options, aliases, and unsupported/deferred features.
- [x] 5.3 Update signed URL generation documentation to describe normalized canonical identity behavior.
- [x] 5.4 Run typecheck, tests, and the project validation command set.
