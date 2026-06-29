## ADDED Requirements

### Requirement: Imgproxy-style watermark options

The system SHALL parse supported imgproxy-style watermark options and normalize them into deterministic transformation options.

#### Scenario: Static watermark request

- **WHEN** a request includes `wm` or `watermark` without `wmu` or `watermark_url` and a static watermark URL is configured
- **THEN** the system SHALL use the configured static watermark image as the overlay source

#### Scenario: Per-request watermark URL

- **WHEN** a request includes `wmu` or `watermark_url` with a base64url-encoded absolute URL
- **THEN** the system SHALL decode and use that URL as the watermark image source

#### Scenario: Watermark canonicalization

- **WHEN** two requests contain equivalent watermark options using accepted aliases or different option ordering
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Invalid watermark option

- **WHEN** a request contains malformed watermark arguments, unsupported watermark positions, invalid opacity, invalid offsets, invalid scale, or an invalid encoded watermark URL
- **THEN** the system SHALL reject the request with a 4xx validation error

### Requirement: Watermark asset safety

The system SHALL validate and fetch watermark image assets with the same network safety posture used for source image fetching.

#### Scenario: Unsafe watermark URL

- **WHEN** a request references a watermark URL with a disallowed protocol, embedded credentials, local/private destination, or non-allowed host
- **THEN** the system SHALL reject the request before fetching or transforming images

#### Scenario: Invalid watermark response

- **WHEN** the watermark response is not an accepted image content type or exceeds configured byte limits
- **THEN** the system SHALL return an error without producing a transformed output

#### Scenario: Signature validation before watermark fetch

- **WHEN** signing enforcement is enabled and the request signature is invalid
- **THEN** the system SHALL reject the request before fetching the source image or the watermark image

### Requirement: Photon-backed watermark composition

The system SHALL apply supported watermarks to the processed base image before output encoding.

#### Scenario: Anchored watermark placement

- **WHEN** a valid request specifies a supported watermark position
- **THEN** the system SHALL place the watermark relative to the processed output image using that anchor position and the provided offsets

#### Scenario: Watermark opacity

- **WHEN** a valid request specifies watermark opacity
- **THEN** the system SHALL apply the opacity modifier to the watermark overlay before composition where Photon support allows

#### Scenario: Watermark scaling

- **WHEN** a valid request specifies a supported non-zero watermark scale
- **THEN** the system SHALL resize the watermark deterministically relative to the processed output image while preserving the watermark aspect ratio

### Requirement: Explicit watermark compatibility boundaries

The system SHALL explicitly reject or document unsupported imgproxy watermark features instead of silently ignoring them.

#### Scenario: Unsupported advanced watermark option

- **WHEN** a request includes unsupported watermark text, shadow, chessboard tiling, or other unsupported advanced watermark behavior
- **THEN** the system SHALL reject the request with an explicit unsupported-option error
