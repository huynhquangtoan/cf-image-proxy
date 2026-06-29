## Context

The target project is a Cloudflare Worker image proxy inspired by `imgproxy`: clients generate URLs containing a source image and transformation options, the service fetches the source, transforms it on demand, and returns the derived image. The original `imgproxy` implementation depends on a standalone Go server and libvips, so it cannot be deployed directly to Cloudflare Workers.

The Worker design must fit Cloudflare runtime constraints: HTTP-only execution, no native libvips process, bounded CPU/memory, WebAssembly module initialization costs, subrequest behavior, Cache API semantics, and edge-safe handling of untrusted remote URLs. `@cf-wasm/photon` provides a practical WebAssembly image processing layer, but it should be treated as a constrained transformation backend rather than a full replacement for all `imgproxy` features.

## Goals / Non-Goals

**Goals:**

- Provide a Worker-native HTTP API for deterministic image transformation requests.
- Support a focused MVP subset of `imgproxy`-style operations: resize, fit/crop mode, rotate, selected filters, and output format/quality controls supported by Photon in the Worker runtime.
- Make remote fetching safe by default through URL validation, origin allowlists or blocklists, size limits, timeout handling, and image content validation.
- Support signed transformation URLs for production deployments.
- Use Cloudflare edge caching for transformed outputs with stable cache keys and configurable response caching policy.
- Keep the implementation modular so parser, signature verifier, fetcher, transformer, and response/cache layers can be tested independently.

**Non-Goals:**

- Full one-to-one compatibility with every `imgproxy` processing option.
- Native libvips support, container deployment, or any server process outside Cloudflare Workers.
- Video, PDF, Photoshop, SVG minification, animated image preservation, object-detection smart crop, watermark compositing, or advanced Pro-only `imgproxy` behavior in the MVP.
- Persisting transformed assets to R2 in the first implementation, unless later added as a separate capability.

## Decisions

### Decision: Use a Worker-first TypeScript architecture

Implement the proxy as a TypeScript Cloudflare Worker with small modules for routing, option parsing, request validation, signing, source fetching, transformation, and response caching.

Alternatives considered:

- Port `imgproxy` directly: rejected because Go/libvips server runtime does not fit Worker deployment.
- Build a Node server and deploy elsewhere: rejected because the purpose is Cloudflare edge deployment.
- Use only Cloudflare Images: rejected for this project because it changes the product shape and does not provide a self-contained Worker image proxy.

### Decision: Define a Worker-native URL contract instead of copying every `imgproxy` URL detail

Use a deterministic path or query contract, for example `/i/<signature>/<options>/<encoded-source-url>` or an equivalent normalized query form. The parser must canonicalize options before signing and caching.

Alternatives considered:

- Exact `imgproxy` path compatibility: useful long-term, but risky for MVP because many options would be parsed but unsupported.
- Free-form query parameters only: simpler, but can create ambiguous cache keys and signature mismatches without strict canonicalization.

### Decision: Treat Photon as a transformation backend with an explicit compatibility matrix

Wrap `@cf-wasm/photon` behind a transformer interface. The implementation should map validated options to Photon operations and reject unsupported combinations with a clear client error.

Alternatives considered:

- Expose Photon operations directly in the public API: rejected because it leaks implementation details and makes future backend changes harder.
- Implement transformations manually: rejected because WebAssembly-backed image primitives are already available.

### Decision: Security validation happens before any remote fetch or transformation

Validate source URLs before fetching: allow only `http:` and `https:`, reject credentials in URLs, reject localhost/private/link-local hosts where detectable, enforce optional configured allowed hosts, and bound redirects. Validate fetched responses using content type and byte limits before decoding.

Alternatives considered:

- Trust signed URLs alone: rejected because signed URLs can still point at internal or oversized resources if signing code is misused.
- Fetch then validate: rejected because SSRF and resource exhaustion protections must happen before network access and before decoding.

### Decision: Signed URLs use HMAC over canonical request data

When a signing secret is configured, require a signature computed over normalized options and encoded source URL. Unsigned mode is allowed for local development or private deployments when explicitly configured.

Alternatives considered:

- Rely on obscurity of encoded URLs: rejected as insufficient for a public proxy.
- JWT for every request: more flexible, but unnecessary for deterministic image transformation URLs and less cache-friendly.

### Decision: Cache transformed responses by canonical transformation identity

Build cache keys from normalized options, encoded source URL, negotiated output format, and relevant source validators when available. Set explicit `Cache-Control` for successful transformed images and avoid caching validation errors by default.

Alternatives considered:

- Cache only source images: lowers origin load but repeats CPU-heavy transformations.
- Cache by raw request URL: simpler, but risks duplicate cache entries for semantically identical option orderings.

## Risks / Trade-offs

- [Risk] Photon may not support every desired output format or option in the Worker runtime → Mitigation: implement a compatibility matrix and reject unsupported options explicitly.
- [Risk] WebAssembly initialization and image decoding may exceed CPU or memory for large inputs → Mitigation: enforce input byte limits, dimension limits where available, output dimension limits, and fail fast before transformation.
- [Risk] Public proxy endpoints can be abused for SSRF or bandwidth amplification → Mitigation: require production signing, support host allowlists, block unsafe URL patterns, limit redirects, and cap response sizes.
- [Risk] Cache poisoning or signature bypass through non-canonical option ordering → Mitigation: centralize canonicalization and use the same canonical representation for validation, signing, and cache keys.
- [Risk] Animated images and metadata behavior can surprise users → Mitigation: document MVP behavior, strip metadata by default where Photon output does so, and reject unsupported animated preservation expectations.

## Migration Plan

1. Create the Worker project structure and install `@cf-wasm/photon`.
2. Implement the request contract, parser, validation, signing, source fetcher, transformation wrapper, and response builder behind tests.
3. Add Wrangler configuration and environment variable documentation.
4. Deploy initially in unsigned development mode to a preview environment with restrictive source allowlists.
5. Enable signing secret and production cache policy before exposing a public endpoint.
6. Roll back by routing traffic away from the Worker or disabling public routes; no persistent data migration is required for the MVP.

## Open Questions

- Which URL shape should be the public default: path-compatible with `imgproxy` concepts, query-based, or both with one canonical internal representation?
- Which output formats are confirmed to work reliably with `@cf-wasm/photon` in the Cloudflare Worker bundling/runtime path?
- Should source host allowlisting be mandatory in production, or should HMAC signing plus private-host blocking be sufficient for early deployments?
- Should a later change add R2-backed persistent derivative storage for cache warming and purge control?
