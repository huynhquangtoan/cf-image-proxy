## ADDED Requirements

### Requirement: Worker transformation endpoint

The system SHALL expose a Cloudflare Worker HTTP endpoint that accepts a source image URL and normalized transformation options in a deterministic request format.

#### Scenario: Valid transformation request

- **WHEN** a client requests the endpoint with a valid source URL and supported transformation options
- **THEN** the system SHALL fetch, transform, and return the derived image response

#### Scenario: Unsupported option request

- **WHEN** a client requests a transformation option that is not supported by the Worker implementation
- **THEN** the system SHALL return a 4xx error describing the unsupported option without fetching or transforming the image

### Requirement: Canonical request parsing

The system SHALL canonicalize transformation options and the source image identity before signature verification, transformation, and cache key generation.

#### Scenario: Equivalent option ordering

- **WHEN** two requests contain the same options in different accepted orderings
- **THEN** the system SHALL derive the same canonical transformation identity for signing and caching

#### Scenario: Invalid option value

- **WHEN** a request contains an invalid dimension, quality, format, rotation, or fit value
- **THEN** the system SHALL reject the request with a 4xx validation error

### Requirement: Secure source fetching

The system SHALL validate source URLs before network access and SHALL enforce configured fetch safety limits.

#### Scenario: Unsafe source URL

- **WHEN** a request references a URL with a disallowed protocol, embedded credentials, local/private destination, or non-allowed host
- **THEN** the system SHALL reject the request before attempting to fetch the source

#### Scenario: Oversized source response

- **WHEN** the source response exceeds the configured byte limit
- **THEN** the system SHALL abort processing and return an error without decoding the full image

#### Scenario: Non-image source response

- **WHEN** the source response does not have an accepted image content type or cannot be decoded as an image
- **THEN** the system SHALL return an error without producing a transformed output

### Requirement: Photon-backed transformations

The system SHALL use `@cf-wasm/photon` or a wrapper around it to perform supported image transformations in the Cloudflare Worker runtime.

#### Scenario: Resize transformation

- **WHEN** a valid request specifies supported width and/or height resize options
- **THEN** the system SHALL return an image resized according to those options and configured fit behavior

#### Scenario: Rotate transformation

- **WHEN** a valid request specifies a supported rotation option
- **THEN** the system SHALL return an image transformed with that rotation

#### Scenario: Filter transformation

- **WHEN** a valid request specifies a supported filter option
- **THEN** the system SHALL apply the corresponding Photon-backed filter before encoding the response

### Requirement: Output encoding controls

The system SHALL allow clients to request supported output formats and quality settings, and SHALL reject unsupported format or quality combinations.

#### Scenario: JPEG quality output

- **WHEN** a valid request asks for JPEG output with an accepted quality value
- **THEN** the system SHALL return a JPEG response encoded with that quality setting where supported

#### Scenario: Unsupported output format

- **WHEN** a request asks for an output format not supported by the Worker implementation
- **THEN** the system SHALL return a 4xx error without emitting a misleading content type

### Requirement: Signed production URLs

The system SHALL support HMAC-signed URLs and SHALL require valid signatures when signing enforcement is enabled.

#### Scenario: Valid signed request

- **WHEN** signing enforcement is enabled and a request contains a valid signature for the canonical transformation identity
- **THEN** the system SHALL continue request processing

#### Scenario: Invalid signed request

- **WHEN** signing enforcement is enabled and a request is missing a signature or contains an invalid signature
- **THEN** the system SHALL reject the request before fetching the source image

### Requirement: Edge cache behavior

The system SHALL use deterministic cache keys and explicit cache response headers for successful transformed image responses.

#### Scenario: Cache hit for canonical equivalent request

- **WHEN** a transformed image has already been cached for a canonical transformation identity
- **THEN** the system SHALL serve the cached response for an equivalent request when it is still fresh

#### Scenario: Error response caching

- **WHEN** the system returns validation, signature, fetch, or transformation errors
- **THEN** the system SHALL avoid caching those errors by default unless explicitly configured otherwise

### Requirement: Operational configuration

The system SHALL provide environment-based configuration for source restrictions, signing behavior, transformation limits, and cache policy.

#### Scenario: Missing required production secret

- **WHEN** signing enforcement is enabled but no signing secret is configured
- **THEN** the system SHALL fail safely rather than accepting unsigned production requests

#### Scenario: Configured transformation limits

- **WHEN** a request exceeds configured input size, output dimension, redirect, or timeout limits
- **THEN** the system SHALL reject or abort the request with an appropriate error

### Requirement: Compatibility documentation

The system SHALL document which `imgproxy`-inspired features are supported, partially supported, or intentionally unsupported in the Cloudflare Worker implementation.

#### Scenario: Unsupported imgproxy feature lookup

- **WHEN** a developer checks the compatibility documentation for an advanced `imgproxy` feature outside the MVP scope
- **THEN** the documentation SHALL state that the feature is unsupported or deferred and describe the closest supported alternative when one exists
