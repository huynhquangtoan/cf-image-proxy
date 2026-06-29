## ADDED Requirements

### Requirement: Imgproxy-style option segments

The system SHALL accept imgproxy-style processing options as slash-separated path segments with colon-separated arguments and reject comma-separated `key_value` option URLs.

#### Scenario: Width and output extension are parsed from imgproxy-style URL parts

- **WHEN** a request uses processing options `w:320` and an encoded source URL ending in `.webp`
- **THEN** the parsed transform options include width `320` and format `webp`

#### Scenario: Comma-separated key_value options are rejected

- **WHEN** a request uses comma-separated options `w_320,fmt_webp` with a valid source URL
- **THEN** the request fails with an `invalid_option` error before fetching the source image

### Requirement: Supported imgproxy option aliases

The system SHALL map supported imgproxy option names and aliases to the Worker transform model for width, height, size, resize, resizing type, output format or extension, quality, rotation, blur, and sharpen.

#### Scenario: Resize shorthand maps to dimensions and fit mode

- **WHEN** a request uses `rs:fit:320:240`
- **THEN** the parsed transform options include width `320`, height `240`, and fit mode `contain`

#### Scenario: Output aliases and URL extension map to the same format

- **WHEN** equivalent requests use supported output format forms such as `f:webp`, `format:webp`, or a `.webp` source extension
- **THEN** the requests produce the same output format and canonical identity when they do not duplicate the semantic format declaration in one URL

#### Scenario: Quality maps to lossy output formats

- **WHEN** a request uses `q:82` with a `.jpg` source extension
- **THEN** the parsed transform options include format `jpeg` and quality `82`

### Requirement: Deterministic canonicalization for equivalent option forms

The system SHALL canonicalize equivalent supported imgproxy-style alias and order-varied option forms to a single deterministic option identity for signing and caching.

#### Scenario: Option order does not affect canonical identity

- **WHEN** two requests contain the same supported options in different orders
- **THEN** both requests produce the same canonical options and canonical identity

#### Scenario: Alias spelling does not affect canonical identity

- **WHEN** two requests use supported aliases for the same transformation
- **THEN** both requests produce the same canonical options and canonical identity

### Requirement: Imgproxy source markers

The system SHALL accept imgproxy-style source markers for supported source URL forms while preserving existing source URL safety validation.

#### Scenario: Plain source marker accepts an absolute URL

- **WHEN** a request ends with `plain/https://example.com/image.jpg@webp`
- **THEN** the source URL is parsed as `https://example.com/image.jpg`, output format is parsed as `webp`, and the source is validated by the existing source security checks

#### Scenario: Encoded source remains accepted

- **WHEN** a request ends with a base64url-encoded absolute source URL, optionally split across path segments and followed by `.webp`
- **THEN** the source URL is decoded, output extension is parsed when present, and the source is validated by the existing source security checks

### Requirement: Explicit rejection for unsupported imgproxy behavior

The system SHALL reject unsupported or behavior-changing imgproxy options with explicit validation errors rather than silently ignoring them.

#### Scenario: Unsupported option is rejected

- **WHEN** a request contains an unsupported imgproxy option such as a watermark or gravity option that cannot be represented by the Worker transform model
- **THEN** the request fails with an `unsupported_option` error before fetching the source image

#### Scenario: Duplicate semantic options are rejected

- **WHEN** a request contains duplicate semantic options such as both `w:320` and `width:640`
- **THEN** the request fails with an `invalid_option` error before fetching the source image

### Requirement: Signing and cache identity use normalized options

The system SHALL verify signatures and build cache keys from the normalized canonical identity produced after imgproxy-compatible option parsing.

#### Scenario: Equivalent option aliases share signature identity

- **WHEN** two equivalent supported requests differ only by option alias spelling or option order
- **THEN** the same normalized canonical identity is used for signature verification

#### Scenario: Equivalent option aliases share cache identity

- **WHEN** two equivalent supported requests differ only by option alias spelling or option order
- **THEN** the same normalized canonical identity is used to derive the transformed-image cache key
