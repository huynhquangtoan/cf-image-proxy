## ADDED Requirements

### Requirement: Gravity crop placement

The system SHALL support imgproxy-style `gravity` / `g` for supported compass anchors when a resize operation uses fill/crop behavior.

#### Scenario: Fill resize with gravity

- **WHEN** a valid request specifies `resize:fill:<width>:<height>` or `resizing_type:fill` with `gravity` / `g`
- **THEN** the system SHALL crop the resized image according to the requested gravity anchor using Photon-backed crop behavior

#### Scenario: Gravity canonicalization

- **WHEN** two valid requests use equivalent gravity aliases or option orderings
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Invalid gravity value

- **WHEN** a request specifies an unsupported gravity value
- **THEN** the system SHALL reject the request with a 4xx validation error before fetching the source image

### Requirement: Device pixel ratio scaling

The system SHALL support a bounded `dpr` option that scales requested output dimensions before transformation while enforcing configured output dimension limits.

#### Scenario: DPR scales dimensions

- **WHEN** a valid request specifies width and/or height with an accepted `dpr` value
- **THEN** the system SHALL transform the image using dimensions multiplied by the DPR value

#### Scenario: DPR respects output limits

- **WHEN** a request's dimensions exceed configured output limits after applying DPR
- **THEN** the system SHALL reject the request with a 4xx validation error before fetching the source image

#### Scenario: DPR participates in canonical identity

- **WHEN** two requests differ only by DPR value
- **THEN** the system SHALL derive distinct canonical identities and cache keys

### Requirement: Photon-backed filter option aliases

The system SHALL expose supported Photon-backed filters through deterministic imgproxy-style parsing, including `filter:<name>` for accepted filter names.

#### Scenario: Supported filter option

- **WHEN** a valid request specifies `filter:none`, `filter:grayscale`, `filter:sepia`, `filter:blur`, or `filter:sharpen`
- **THEN** the system SHALL apply the corresponding supported Photon-backed filter behavior or no-op for `none`

#### Scenario: Filter alias canonicalization

- **WHEN** two valid requests specify the same supported filter through equivalent accepted aliases
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Unsupported filter value

- **WHEN** a request specifies an unsupported filter value
- **THEN** the system SHALL reject the request with a 4xx validation error before fetching the source image

### Requirement: Cachebuster identity input

The system SHALL support `cachebuster` / `cb` as an identity-only option that affects signing and cache keys without changing transformed pixels.

#### Scenario: Cachebuster changes cache key

- **WHEN** two valid requests differ only by `cachebuster` / `cb` value
- **THEN** the system SHALL derive distinct canonical identities and cache keys

#### Scenario: Cachebuster does not change transformation

- **WHEN** a valid request specifies `cachebuster` / `cb`
- **THEN** the system SHALL pass the same pixel-changing transformation options to Photon as an equivalent request without cachebuster

### Requirement: Signed URL expiration

The system SHALL support `expires` / `exp` as a canonical Unix timestamp option and SHALL reject expired requests before network access.

#### Scenario: Future expiration

- **WHEN** a valid request specifies an `expires` / `exp` timestamp in the future
- **THEN** the system SHALL include the expiration value in the canonical identity and continue request processing

#### Scenario: Expired request

- **WHEN** a request specifies an `expires` / `exp` timestamp that is not in the future
- **THEN** the system SHALL reject the request before fetching the source image or watermark image

#### Scenario: Invalid expiration value

- **WHEN** a request specifies a non-integer or otherwise invalid `expires` / `exp` value
- **THEN** the system SHALL reject the request with a 4xx validation error before fetching the source image

## MODIFIED Requirements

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
