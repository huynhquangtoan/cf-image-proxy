## Context

The Worker is moving to root imgproxy-style `/<signature>/<processing-options>/<source-url>` where processing options are slash-separated imgproxy segments such as `rs:fit:320:240/plain/<source>@webp` or `w:320/h:240/q:82/<encoded-source>.jpg`. The previous comma-separated `key_value` syntax such as `w_320,fmt_webp` is intentionally removed so the public URL grammar remains imgproxy-style only.

This change should make supported transformations as close to imgproxy URL-compatible as possible so users can migrate by changing the base URL and keeping supported processing options intact. The Worker still uses its existing security model, transformation engine, HMAC verification, and cache architecture.

## Goals / Non-Goals

**Goals:**

- Accept imgproxy-style option segments with colon-separated arguments in the existing signed route.
- Map commonly used imgproxy options to the current supported transformation model: resize dimensions, resizing type / fit, output format, quality, rotation, and supported filters.
- Support imgproxy source markers enough for practical migration, including base64url sources and `plain/<url>` sources.
- Canonicalize semantically equivalent supported option forms to one deterministic identity for signing and caching.
- Continue to reject unsafe, duplicate, malformed, unsupported, or behavior-changing options with explicit errors.
- Remove the comma-separated `key_value` option parser so only imgproxy-style URLs are accepted.

**Non-Goals:**

- Implement every imgproxy transformation feature.
- Add unsupported Photon behaviors such as gravity, smart crop, trim, watermarking, metadata preservation, object detection, SVG/video/PDF processing, or animated image preservation.
- Guarantee compatibility with imgproxy signatures; only the URL option grammar and supported transformation semantics are targeted.
- Silently ignore unsupported imgproxy options, because that could produce images different from what users expect.

## Decisions

1. **Route shape follows imgproxy at the root path.**
   Parse `/<signature>/...` directly so supported imgproxy URLs can migrate by changing only the service base URL. After the signature, parse imgproxy-like processing options until the source marker. Support source marker `plain/<absolute-url>@<extension>` and encoded source values with optional `.extension`, including encoded sources split across path segments.

2. **Introduce a normalized option parser before validation.**
   Split parsing into two stages: grammar parsing and semantic validation. The grammar parser converts imgproxy `key:arg[:arg]/key:arg` segments into a common intermediate representation. The semantic validator maps that representation to `TransformOptions`, applies bounds from `AppConfig`, and enforces duplicate/unsupported behavior.

3. **Canonical identity uses imgproxy-style normalized tokens.**
   Canonical options should be emitted in a deterministic imgproxy-compatible order for supported fields: resize dimensions, resizing type, rotation, blur/sharpen filter mapping, format, quality. Multiple accepted imgproxy aliases such as `w:320` and `width:320` resolve to the same canonical identity. This keeps signatures and cache keys stable independent of option order or alias spelling.

4. **Map imgproxy resize semantics conservatively.**
   Support `rs:<type>:<width>:<height>[:<enlarge>[:<extend>]]`, `s:<width>:<height>`, `rt:<type>`, and common aliases for width and height. Map supported resizing types to existing fit modes: `fit` → contain, `fill` → cover, `force` → fill, and `auto` → inside where safe. Reject resizing options that require unsupported gravity, enlargement, extend, or smart behavior unless they can be represented without changing semantics.

5. **Reject unsupported behavior-changing options explicitly.**
   Unsupported imgproxy options must return `unsupported_option` instead of being ignored. This prevents silent data loss and prevents users from thinking they have a true 1:1 result for features this Worker does not implement.

6. **Tests define compatibility boundaries.**
   Add parser and integration tests for imgproxy-style valid URLs, alias equivalence, canonical equivalence, duplicate detection, unsupported option rejection, source marker handling, and comma-separated format rejection. These tests become the compatibility contract for migration.

## Risks / Trade-offs

- **Risk: Users expect complete imgproxy compatibility.** → Mitigate with documentation that separates supported 1:1 options from explicit unsupported features.
- **Risk: Canonical identity changes may invalidate existing signed URLs or cached derivatives.** → Mitigate by documenting that comma-separated URLs must be rewritten and signatures must be generated over the new canonical identity after implementation.
- **Risk: imgproxy has nuanced resize behavior that Photon cannot exactly match.** → Mitigate by only mapping semantics that are representable and rejecting the rest.
- **Risk: Slash-separated options interact with raw source URLs.** → Mitigate with explicit source markers (`plain/` or encoded source terminal segment) and tests for URL decoding.
- **Risk: Broader parser grammar increases ambiguity.** → Mitigate with a single intermediate representation, deterministic duplicate detection, and clear precedence rules.
