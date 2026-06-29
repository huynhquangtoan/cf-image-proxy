## 1. Project Setup

- [x] 1.1 Create a TypeScript Cloudflare Worker project structure with source, test, and configuration files.
- [x] 1.2 Add Worker dependencies including `@cf-wasm/photon`, Wrangler, TypeScript, and the selected test runner.
- [x] 1.3 Configure Wrangler for local development, preview deployment, compatibility date, and required environment variables.
- [x] 1.4 Add baseline scripts for development, tests, typechecking, and deployment validation.

## 2. Request Contract and Configuration

- [x] 2.1 Define the public image transformation URL format and internal canonical request representation.
- [x] 2.2 Implement environment configuration loading for signing mode, source restrictions, cache policy, input limits, output limits, redirects, and timeouts.
- [x] 2.3 Implement option parsing and validation for dimensions, fit/crop behavior, rotation, filters, output format, and quality.
- [x] 2.4 Add parser tests covering valid requests, invalid values, unsupported options, and equivalent canonical option ordering.

## 3. Signing and Security Validation

- [x] 3.1 Implement HMAC signature verification over the canonical transformation identity.
- [x] 3.2 Add safe unsigned development mode and fail-safe behavior when production signing is enabled without a secret.
- [x] 3.3 Implement source URL validation for protocol, credentials, host allowlists, and unsafe local/private destinations where detectable.
- [x] 3.4 Add tests proving invalid signatures and unsafe source URLs are rejected before source fetch.

## 4. Source Fetching

- [x] 4.1 Implement the source fetcher with redirect limits, timeout handling, accepted content-type checks, and byte-size enforcement.
- [x] 4.2 Implement error mapping for fetch failures, oversized responses, non-image responses, and decode failures.
- [x] 4.3 Add tests for successful fetches, redirect handling, oversized responses, non-image responses, and network errors.

## 5. Photon Transformation Pipeline

- [x] 5.1 Create a Photon transformer wrapper that initializes WebAssembly safely in the Worker runtime.
- [x] 5.2 Map validated resize, fit/crop, rotate, and selected filter options to supported Photon operations.
- [x] 5.3 Implement output encoding for supported formats and quality controls, with explicit rejection for unsupported combinations.
- [x] 5.4 Add transformation tests using fixture images for resize, rotation, filter, output content type, and unsupported format behavior.

## 6. Cache and Response Handling

- [x] 6.1 Implement deterministic transformed-image cache keys from canonical request identity and output negotiation.
- [x] 6.2 Integrate Cloudflare Cache API reads and writes for successful transformed responses.
- [x] 6.3 Add response headers for `Content-Type`, `Cache-Control`, cache status, and safe error responses.
- [x] 6.4 Add tests for cache hits, cache misses, canonical-equivalent cache keys, and non-cached error responses.

## 7. Worker Routing and Integration

- [x] 7.1 Wire routing from incoming Worker `fetch` events through parsing, signing, source validation, fetch, transform, cache, and response layers.
- [x] 7.2 Add health or diagnostic behavior that does not expose secrets or unsafe runtime details.
- [x] 7.3 Add integration tests for full valid transformation requests and representative failure paths.
- [x] 7.4 Run typecheck and the full test suite locally.

## 8. Documentation and Compatibility

- [x] 8.1 Document environment variables, Wrangler setup, local development, and deployment steps.
- [x] 8.2 Document the image transformation URL format with examples for resize, crop/fit, rotate, filter, format, and quality.
- [x] 8.3 Document signed URL generation and production security recommendations.
- [x] 8.4 Document the `imgproxy` compatibility matrix, including supported, partially supported, unsupported, and deferred features.
