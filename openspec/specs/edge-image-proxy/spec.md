## ADDED Requirements

### Requirement: Worker transformation endpoint

The system SHALL expose a Cloudflare Worker HTTP endpoint that accepts a source image URL and normalized transformation options in a deterministic request format, including supported watermark transformation options.

#### Scenario: Valid transformation request

- **WHEN** a client requests the endpoint with a valid source URL and supported transformation options
- **THEN** the system SHALL fetch, transform, and return the derived image response

#### Scenario: Valid watermarked transformation request

- **WHEN** a client requests the endpoint with a valid source URL, supported transformation options, and supported watermark options
- **THEN** the system SHALL fetch required image assets, apply the watermark to the processed image, and return the derived image response

#### Scenario: Unsupported option request

- **WHEN** a client requests a transformation option that is not supported by the Worker implementation
- **THEN** the system SHALL return a 4xx error describing the unsupported option without fetching or transforming the image

### Requirement: Canonical request parsing

The system SHALL canonicalize transformation options, watermark options, watermark source identity when request-controlled, and the source image identity before signature verification, transformation, and cache key generation.

#### Scenario: Equivalent option ordering

- **WHEN** two requests contain the same options in different accepted orderings
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Equivalent watermark aliases

- **WHEN** two requests contain equivalent watermark options using accepted aliases
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Invalid option value

- **WHEN** a request contains an invalid dimension, quality, format, rotation, fit value, gravity value, DPR value, filter value, cachebuster value, expiration timestamp, or watermark value
- **THEN** the system SHALL reject the request with a 4xx validation error

#### Scenario: Equivalent gravity aliases

- **WHEN** two requests contain the same supported gravity anchor using accepted aliases or option orderings
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Equivalent filter aliases

- **WHEN** two requests contain the same supported Photon-backed filter using accepted aliases
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Distinct identity-only options

- **WHEN** two requests differ by DPR, cachebuster, or expiration value
- **THEN** the system SHALL derive distinct canonical identities for signing and caching

### Requirement: Secure source fetching

The system SHALL validate source URLs and watermark URLs before network access and SHALL enforce configured fetch safety limits.

#### Scenario: Unsafe source URL

- **WHEN** a request references a URL with a disallowed protocol, embedded credentials, local/private destination, or non-allowed host
- **THEN** the system SHALL reject the request before attempting to fetch the source

#### Scenario: Unsafe watermark URL

- **WHEN** a request references a watermark URL with a disallowed protocol, embedded credentials, local/private destination, or non-allowed host
- **THEN** the system SHALL reject the request before attempting to transform the image

#### Scenario: Oversized source response

- **WHEN** the source response exceeds the configured byte limit
- **THEN** the system SHALL abort processing and return an error without decoding the full image

#### Scenario: Oversized watermark response

- **WHEN** the watermark response exceeds the configured byte limit
- **THEN** the system SHALL abort processing and return an error without producing a transformed output

#### Scenario: Non-image source response

- **WHEN** the source response does not have an accepted image content type or cannot be decoded as an image
- **THEN** the system SHALL return an error without producing a transformed output

### Requirement: Photon-backed transformations

The system SHALL use `@cf-wasm/photon` or a wrapper around it to perform supported image transformations in the Cloudflare Worker runtime, including supported watermark composition.

#### Scenario: Resize transformation

- **WHEN** a valid request specifies supported width and/or height resize options
- **THEN** the system SHALL return an image resized according to those options and configured fit behavior

#### Scenario: Fill resize with gravity

- **WHEN** a valid request specifies `resize:fill:<width>:<height>` or `resizing_type:fill` with a supported `gravity` / `g` anchor
- **THEN** the system SHALL crop the resized image according to the requested gravity anchor using Photon-backed crop behavior

#### Scenario: DPR-scaled transformation

- **WHEN** a valid request specifies width and/or height with an accepted `dpr` value
- **THEN** the system SHALL transform the image using dimensions multiplied by the DPR value while respecting configured output limits

#### Scenario: Identity-only options do not alter pixels

- **WHEN** a valid request specifies `cachebuster` / `cb` or `expires` / `exp`
- **THEN** the system SHALL include those values in canonical identity without changing pixel-transforming Photon arguments

#### Scenario: Rotate transformation

- **WHEN** a valid request specifies a supported rotation option
- **THEN** the system SHALL return an image transformed with that rotation

#### Scenario: Filter transformation

- **WHEN** a valid request specifies `filter:none`, `filter:grayscale`, `filter:sepia`, `filter:blur`, `filter:sharpen`, or an equivalent accepted direct alias
- **THEN** the system SHALL apply the corresponding Photon-backed filter behavior or no-op for `none` before encoding the response

#### Scenario: Watermark transformation

- **WHEN** a valid request specifies supported watermark options
- **THEN** the system SHALL apply the watermark after base resize, crop, rotation, and filter operations and before output encoding

### Requirement: Output encoding controls

The system SHALL allow clients to request supported output formats and quality settings, and SHALL reject unsupported format or quality combinations.

#### Scenario: Quality-only output

- **WHEN** a valid request specifies only an accepted JPEG quality value and/or output format as processing options
- **THEN** the system SHALL treat the request as a valid image processing request and return the image encoded with those output controls where supported

#### Scenario: JPEG quality output

- **WHEN** a valid request asks for JPEG output with an accepted quality value
- **THEN** the system SHALL return a JPEG response encoded with that quality setting where supported

#### Scenario: Unsupported output format

- **WHEN** a request asks for an output format not supported by the Worker implementation
- **THEN** the system SHALL return a 4xx error without emitting a misleading content type

### Requirement: Signed production URLs

The system SHALL support HMAC-signed URLs, SHALL accept documented unsigned signature aliases only when signing enforcement is not required, and SHALL require valid signatures when signing enforcement is enabled.

#### Scenario: Unsigned alias request in non-required signing mode

- **WHEN** signing enforcement is not required and a request uses `unsigned`, `unsafe`, `insecure`, or `_` as the signature segment
- **THEN** the system SHALL treat the request as an unsigned request and continue processing

#### Scenario: Valid signed request

- **WHEN** signing enforcement is enabled and a request contains a valid signature for the canonical transformation identity
- **THEN** the system SHALL continue request processing

#### Scenario: Invalid signed request

- **WHEN** signing enforcement is enabled and a request is missing a signature or contains an invalid signature
- **THEN** the system SHALL reject the request before fetching the source image or the watermark image

#### Scenario: Future expiration

- **WHEN** a valid request specifies an `expires` / `exp` timestamp in the future
- **THEN** the system SHALL include the expiration value in the canonical identity and continue request processing

#### Scenario: Expired request

- **WHEN** a request specifies an `expires` / `exp` timestamp that is not in the future
- **THEN** the system SHALL reject the request before fetching the source image or watermark image

### Requirement: Edge cache behavior

The system SHALL use deterministic cache keys that include all behavior-changing transformation inputs, watermark inputs, and supported identity-only inputs, and SHALL emit explicit cache response headers for successful transformed image responses.

#### Scenario: Cache hit for canonical equivalent request

- **WHEN** a transformed image has already been cached for a canonical transformation identity
- **THEN** the system SHALL serve the cached response for an equivalent request when it is still fresh

#### Scenario: Distinct cache key for distinct watermark input

- **WHEN** two requests differ by watermark options or per-request watermark URL
- **THEN** the system SHALL derive different cache keys for the transformed outputs

#### Scenario: Distinct cache key for cachebuster and DPR inputs

- **WHEN** two valid requests differ only by `cachebuster` / `cb` value or DPR value
- **THEN** the system SHALL derive different cache keys for the transformed outputs

#### Scenario: Error response caching

- **WHEN** the system returns validation, signature, fetch, or transformation errors
- **THEN** the system SHALL avoid caching those errors by default unless explicitly configured otherwise

### Requirement: Operational configuration

The system SHALL provide environment-based configuration for source restrictions, watermark source restrictions, signing behavior, transformation limits, and cache policy.

#### Scenario: Missing required production secret

- **WHEN** signing enforcement is enabled but no signing secret is configured
- **THEN** the system SHALL fail safely rather than accepting unsigned production requests

#### Scenario: Configured transformation limits

- **WHEN** a request exceeds configured input size, output dimension, redirect, or timeout limits
- **THEN** the system SHALL reject or abort the request with an appropriate error

#### Scenario: Static watermark configuration

- **WHEN** a request uses `wm` or `watermark` without a per-request watermark URL
- **THEN** the system SHALL require a configured static watermark URL before applying the watermark

### Requirement: Compatibility documentation

The system SHALL document which `imgproxy`-inspired features are supported, partially supported, or intentionally unsupported in the Cloudflare Worker implementation, including watermark behavior and Photon-supported option additions.

#### Scenario: Unsupported imgproxy feature lookup

- **WHEN** a developer checks the compatibility documentation for an advanced `imgproxy` feature outside the supported Worker and Photon-backed scope
- **THEN** the documentation SHALL state that the feature is unsupported or deferred and describe the closest supported alternative when one exists

#### Scenario: Watermark compatibility lookup

- **WHEN** a developer checks the compatibility documentation for watermark options
- **THEN** the documentation SHALL state which watermark options are supported, partially supported, or unsupported and describe any known semantic differences from imgproxy

#### Scenario: Photon-supported option lookup

- **WHEN** a developer checks the compatibility documentation for gravity, DPR, filters, cachebuster, or expiration
- **THEN** the documentation SHALL state the supported syntax, behavior, and limitations for those options
