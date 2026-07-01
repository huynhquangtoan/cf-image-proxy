# Cloudflare Image Proxy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/huynhquangtoan/cf-image-proxy)

A Worker-native image proxy inspired by `imgproxy`. It accepts deterministic imgproxy-style processing URLs, validates source images safely, transforms them with `@cf-wasm/photon`, and caches successful derivatives at the edge.

## URL format

The Worker follows the imgproxy URL shape at the root path: signature, processing options, source URL, and optional output extension.

```text
/<signature>/plain/<absolute-source-url>
/<signature>/<processing-options>/plain/<absolute-source-url>@<extension>
/<signature>/<processing-options>/<base64url-source-url>.<extension>
```

Use `unsigned` as the signature only when `SIGNING_MODE=development` or `SIGNING_MODE=optional`. For imgproxy migration compatibility, `unsafe`, `insecure`, and `_` are accepted as unsigned signature aliases in those same non-required modes.

Processing options are slash-separated path segments with colon-separated arguments:

```text
<option-name>:<argument1>:<argument2>:...:<argumentN>
```

Option order and supported aliases do not affect signing or cache identity. Encoded source URLs use UTF-8 base64url without padding and may be split across multiple path segments, like imgproxy. Plain source URLs can be used without processing options for passthrough output that preserves the original source bytes and content type, can specify the output extension after `@`, and encoded source URLs can specify it after `.`.

### Supported processing options

| Option        | Aliases                | Values                                                                                         |
| ------------- | ---------------------- | ---------------------------------------------------------------------------------------------- |
| Width         | `w`, `width`           | Integer from 1 to `MAX_OUTPUT_WIDTH`; imgproxy `0` means omitted                               |
| Height        | `h`, `height`          | Integer from 1 to `MAX_OUTPUT_HEIGHT`; imgproxy `0` means omitted                              |
| Size          | `s`, `size`            | `size:<width>:<height>[:<enlarge>[:<extend>]]`; truthy `enlarge`/`extend` is rejected          |
| Resize        | `rs`, `resize`         | `resize:<type>:<width>:<height>[:<enlarge>[:<extend>]]`; truthy `enlarge`/`extend` is rejected |
| Resizing type | `rt`, `resizing_type`  | `fit`, `fill`, `force`, `auto`                                                                 |
| Gravity       | `g`, `gravity`         | `ce`, `no`, `so`, `ea`, `we`, `noea`, `nowe`, `soea`, `sowe`; used by fill/crop resizing       |
| DPR           | `dpr`                  | Decimal number from `0.1` to `4`; scales width/height before max output limit checks           |
| Rotation      | `rot`, `rotate`        | `0`, `90`, `180`, `270`                                                                        |
| Filter        | `filter`               | `none`, `grayscale`, `sepia`, `blur`, `sharpen`                                                |
| Grayscale     | `gr`, `grayscale`      | Truthy values enable the grayscale filter; falsey values are ignored                           |
| Sepia         | `sepia`                | Truthy values enable the sepia filter; falsey values are ignored                               |
| Blur          | `bl`, `blur`           | Any truthy present sigma value maps to the Worker blur filter                                  |
| Sharpen       | `sh`, `sharpen`        | Any truthy present sigma value maps to the Worker sharpen filter                               |
| Format        | `f`, `format`, `ext`   | `png`, `jpg`/`jpeg`, `webp`; also accepted as URL extension                                    |
| Quality       | `q`, `quality`         | Integer from 1 to 100 for `jpeg`; valid as a JPEG quality-only processing URL                   |
| Cachebuster   | `cb`, `cachebuster`    | 1-128 URL-safe characters; affects signatures/cache keys without changing pixels               |
| Expires       | `exp`, `expires`       | Positive Unix timestamp in seconds; expired requests are rejected before network fetches       |
| Watermark     | `wm`, `watermark`      | `wm:<opacity>:<position>:<x_offset>:<y_offset>:<scale>`; defaults to `1:soea:10:10:0`          |
| Watermark URL | `wmu`, `watermark_url` | UTF-8 base64url absolute image URL; omitted means use configured `WATERMARK_URL`               |

#### Watermark options

Use `wm` or `watermark` to enable an image watermark:

```text
wm:<opacity>:<position>:<x_offset>:<y_offset>:<scale>
```

If an argument is empty or omitted, the Worker uses these defaults:

```text
wm:1:soea:10:10:0
```

| Argument   | Meaning                                                                                                          | Accepted values                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `opacity`  | Watermark opacity. `1` is fully opaque, `0` is fully transparent.                                                | Decimal number from `0` to `1`                               |
| `position` | Anchor point on the processed output image. See the position table below.                                        | `ce`, `no`, `so`, `ea`, `we`, `noea`, `nowe`, `soea`, `sowe` |
| `x_offset` | Horizontal offset in pixels from the selected anchor edge.                                                       | Integer from `0` to `4096`                                   |
| `y_offset` | Vertical offset in pixels from the selected anchor edge.                                                         | Integer from `0` to `4096`                                   |
| `scale`    | Watermark width as a ratio of the processed output image width. `0` keeps the watermark's original decoded size. | Decimal number from `0` to `1`                               |

Watermark position codes follow imgproxy-style compass anchors:

| Position | Meaning    | Placement behavior                                                                                                |
| -------- | ---------- | ----------------------------------------------------------------------------------------------------------------- |
| `ce`     | Center     | Center of the image. `x_offset` moves right, `y_offset` moves down.                                               |
| `no`     | North      | Top center. `x_offset` moves right from center, `y_offset` moves down from top.                                   |
| `so`     | South      | Bottom center. `x_offset` moves right from center, `y_offset` moves up from bottom.                               |
| `ea`     | East       | Right center. `x_offset` moves left from right edge, `y_offset` moves down from center.                           |
| `we`     | West       | Left center. `x_offset` moves right from left edge, `y_offset` moves down from center.                            |
| `noea`   | North-east | Top-right corner. `x_offset` moves left from right edge, `y_offset` moves down from top.                          |
| `nowe`   | North-west | Top-left corner. `x_offset` moves right from left edge, `y_offset` moves down from top.                           |
| `soea`   | South-east | Bottom-right corner. `x_offset` moves left from right edge, `y_offset` moves up from bottom. This is the default. |
| `sowe`   | South-west | Bottom-left corner. `x_offset` moves right from left edge, `y_offset` moves up from bottom.                       |

Use `wmu` or `watermark_url` to provide a per-request watermark image URL:

```text
wmu:<base64url-watermark-url>
```

The decoded watermark URL must be an absolute `http` or `https` URL. If `wmu` is omitted, `wm` uses the static `WATERMARK_URL` environment variable. Watermark URL validation uses `ALLOWED_WATERMARK_HOSTS` when configured; otherwise it falls back to `ALLOWED_SOURCE_HOSTS`.

Example using a per-request watermark:

```text
/unsigned/w:800/wm:0.65:soea:24:24:0.18/wmu:<base64url-watermark-url>/<base64url-source-url>.webp
```

Unsupported advanced watermark options such as text, shadow, rotation, alternate paths, and repeat/chessboard tiling are rejected with explicit errors instead of being ignored.

Unsupported behavior-changing imgproxy options such as trim, presets, background/extend behavior, metadata controls, smart/object-detection crop, text rendering, and animated/PDF/video options are rejected with explicit errors instead of being ignored.

### Examples

```text
/insecure/q:85/<base64url-source-url>.jpg
/unsigned/w:320/plain/https://example.com/image.png@webp
/unsigned/rs:fit:600:400/q:82/<base64url-source-url>.jpg
/unsigned/resize:fill:800:600:0/g:noea/dpr:2/rot:90/filter:sharpen/<base64url-source-url>.png
/unsigned/w:800/cb:v2/exp:4102444800/wm:0.65:soea:24:24:0.18/wmu:<base64url-watermark-url>/<base64url-source-url>.webp
```

Do not combine `format`/`f` with an output extension unless they name the same format; duplicate semantic output format declarations are rejected.

## Environment variables

| Variable                  | Default       | Purpose                                                                                   |
| ------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `SIGNING_MODE`            | `development` | `development`, `optional`, or `required`                                                  |
| `SIGNING_SECRET`          | unset         | HMAC secret required when signing is enforced                                             |
| `ALLOWED_SOURCE_HOSTS`    | unset         | Comma-separated source host allowlist; subdomains are allowed; `*` allows any public host |
| `WATERMARK_URL`           | unset         | Static watermark image URL used by `wm` requests without `wmu`                            |
| `ALLOWED_WATERMARK_HOSTS` | unset         | Comma-separated watermark host allowlist; falls back to `ALLOWED_SOURCE_HOSTS` when unset |
| `CACHE_TTL_SECONDS`       | `31536000`    | `Cache-Control` max-age for successful transformed images                                 |
| `MAX_INPUT_BYTES`         | `5242880`     | Maximum source response body size                                                         |
| `MAX_OUTPUT_WIDTH`        | `4096`        | Maximum accepted output width                                                             |
| `MAX_OUTPUT_HEIGHT`       | `4096`        | Maximum accepted output height                                                            |
| `MAX_REDIRECTS`           | `3`           | Maximum followed source redirects                                                         |
| `FETCH_TIMEOUT_MS`        | `5000`        | Source fetch timeout                                                                      |

Set secrets with Wrangler rather than committing them:

```bash
npx wrangler secret put SIGNING_SECRET
```

## Local development

```bash
npm install
npm run dev
```

Run validation locally:

```bash
npm run typecheck
npm test
npm run check
```

## Deployment

Preview dry run:

```bash
npm run deploy:dry-run
```

Deploy:

```bash
npm run deploy
```

For production, set `SIGNING_MODE=required`, configure `SIGNING_SECRET`, and prefer a restrictive `ALLOWED_SOURCE_HOSTS` value.

## Signed URL generation

Sign the normalized canonical identity:

```text
<canonical-processing-options>/<base64url-source-url>
```

Canonical options are emitted as imgproxy-style segments in this order:

```text
w,h,dpr,rt,g,rot,filter,f,q,wm,wmu,cb,exp
```

For example, these URLs normalize to the same canonical options:

```text
/unsigned/w:320/<source>.webp
/unsigned/width:320/format:webp/<source>
```

Canonical options:

```text
w:320/rt:fit/g:ce/rot:0/filter:none/f:webp
```

Use HMAC-SHA-256 with `SIGNING_SECRET`, then encode the signature as base64url without padding. Requests with invalid or missing signatures are rejected before the source image or watermark image is fetched.

Watermark, DPR, gravity, cachebuster, and expiration options participate in the canonical identity. Per-request `wmu` values are re-encoded into normalized base64url form and included in signatures and cache keys. Static `WATERMARK_URL` content is not embedded in each canonical identity; use versioned watermark URLs or purge cache when replacing static watermark content. `cachebuster` and `expires` are identity-only options: they affect signatures and cache keys, but do not alter Photon transformation arguments.

## Migration from imgproxy

For supported options, replace the imgproxy service base URL with this Worker route prefix and keep imgproxy-style processing option segments. Unsigned imgproxy URLs commonly use arbitrary placeholder signatures such as `unsafe` or `_`; this Worker accepts `unsigned`, `unsafe`, `insecure`, and `_` as unsigned aliases only when `SIGNING_MODE` is `development` or `optional`. This Worker does not implement imgproxy signatures, so generate signatures over this Worker's normalized canonical identity when signing is required.

This project accepts imgproxy-style processing options only. Older comma-separated `key_value` URLs are rejected; rewrite them to slash-separated colon syntax before migration.

## Security notes

The Worker rejects source and watermark URLs with unsupported protocols, embedded credentials, localhost/private IPv4 ranges, selected unsafe IPv6 ranges, and hosts outside the configured allowlist. Use `*` in `ALLOWED_SOURCE_HOSTS` or `ALLOWED_WATERMARK_HOSTS` to allow any public host while still blocking unsafe local/private destinations. Watermark hosts use `ALLOWED_WATERMARK_HOSTS` when set, otherwise they fall back to `ALLOWED_SOURCE_HOSTS`. The Worker checks content type and size before image decoding and does not cache error responses by default.

## imgproxy compatibility

| Area                                      | Status              | Notes                                                                                                                                  |
| ----------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| URL-driven transforms                     | Supported subset    | Signature, processing options, `plain/` marker, encoded source URL, and output extension shape                                         |
| Resize                                    | Supported subset    | Width, height, `size`, `resize`, and representable resizing types                                                                      |
| Crop/fit                                  | Partially supported | Fill crop uses supported gravity anchors; smart/object-detection crop remains unsupported                                              |
| DPR                                       | Supported           | `dpr` scales output dimensions before enforcing configured output limits                                                               |
| Rotation                                  | Supported           | `0`, `90`, `180`, `270`                                                                                                                |
| Filters                                   | Supported subset    | `filter:none`, `filter:grayscale`, `filter:sepia`, `filter:blur`, `filter:sharpen`, plus direct aliases                                |
| Output formats                            | Supported subset    | `png`, `jpg`/`jpeg`, `webp`; quality for lossy formats                                                                                 |
| HMAC signatures                           | Worker-specific     | HMAC over this Worker's normalized canonical identity, including supported identity-only options                                       |
| Cachebuster / expiration                  | Supported           | `cachebuster`/`cb` varies canonical identity; `expires`/`exp` rejects stale requests before network fetches                            |
| Edge caching                              | Supported           | Cloudflare Cache API for successful transformations                                                                                    |
| Watermarks                                | Supported subset    | Image watermark overlays via `wm` and optional `wmu`; opacity, anchor position, offsets, and width-relative scale are supported        |
| Watermark text/shadow/rotation/tiling     | Unsupported         | `wmt`, `wmsh`, rotation, chessboard/repeat tiling, font/Pango behavior, and exact imgproxy Pro text semantics are rejected or deferred |
| Animated image preservation               | Unsupported         | MVP treats Photon output as static image data; watermarking animated GIF/WebP inputs does not preserve animation frames                |
| Metadata, object detection, video/PDF/SVG | Deferred            | Outside the Photon-backed Worker scope                                                                                                 |
