import { base64UrlDecode, base64UrlEncode } from "./encoding";
import { ProxyError } from "./errors";
import type {
  AppConfig,
  CanonicalImageRequest,
  FilterOption,
  FitMode,
  GravityAnchor,
  OutputFormat,
  TransformOptions,
  WatermarkPosition,
} from "./types";

const FIT_VALUES = new Set<FitMode>(["contain", "cover", "fill", "inside"]);
const FORMAT_VALUES = new Set<OutputFormat>(["source", "png", "jpeg", "webp"]);
const FILTER_VALUES = new Set<FilterOption>(["none", "grayscale", "sepia", "blur", "sharpen"]);
const GRAVITY_ANCHORS = new Set<GravityAnchor>([
  "ce",
  "no",
  "so",
  "ea",
  "we",
  "noea",
  "nowe",
  "soea",
  "sowe",
]);
const WATERMARK_POSITIONS = new Set<WatermarkPosition>([
  "ce",
  "no",
  "so",
  "ea",
  "we",
  "noea",
  "nowe",
  "soea",
  "sowe",
]);
const DEFAULT_WATERMARK = {
  opacity: 1,
  position: "soea" as WatermarkPosition,
  xOffset: 10,
  yOffset: 10,
  scale: 0,
};
const OPTION_ALIASES = new Map([
  ["w", "w"],
  ["width", "w"],
  ["h", "h"],
  ["height", "h"],
  ["s", "size"],
  ["size", "size"],
  ["rs", "rs"],
  ["resize", "rs"],
  ["rt", "rt"],
  ["resizing_type", "rt"],
  ["g", "g"],
  ["gravity", "g"],
  ["dpr", "dpr"],
  ["rot", "rot"],
  ["rotate", "rot"],
  ["filter", "filter"],
  ["grayscale", "grayscale"],
  ["gr", "grayscale"],
  ["sepia", "sepia"],
  ["blur", "blur"],
  ["bl", "blur"],
  ["sharpen", "sharpen"],
  ["sh", "sharpen"],
  ["f", "fmt"],
  ["format", "fmt"],
  ["ext", "fmt"],
  ["q", "q"],
  ["quality", "q"],
  ["cachebuster", "cb"],
  ["cb", "cb"],
  ["expires", "exp"],
  ["exp", "exp"],
  ["wm", "wm"],
  ["watermark", "wm"],
  ["wmu", "wmu"],
  ["watermark_url", "wmu"],
]);

const RESIZE_FIT_ALIASES = new Map<string, FitMode>([
  ["fit", "contain"],
  ["fill", "cover"],
  ["force", "fill"],
  ["auto", "inside"],
]);

const UNSUPPORTED_OPTIONS = new Set([
  "crop",
  "c",
  "wmt",
  "watermark_text",
  "wmsh",
  "watermark_shadow",
  "wmr",
  "watermark_rotate",
  "wmp",
  "watermark_path",
  "trim",
  "t",
  "extend",
  "ex",
  "extend_aspect_ratio",
  "extend_ar",
  "exar",
  "enlarge",
  "el",
  "background",
  "bg",
  "zoom",
  "z",
  "preset",
  "pr",
  "max_bytes",
  "mb",
  "metadata",
  "strip_metadata",
  "sm",
  "resizing_algorithm",
  "ra",
  "auto_rotate",
  "ar",
  "flip",
  "flop",
  "pixelate",
  "pix",
  "unsharp_masking",
  "ush",
  "format_quality",
  "fq",
  "page",
  "pg",
]);

interface ImageRoute {
  signature: string;
  optionSegments: string[];
  sourcePath: string;
  extension?: string;
  allowNoTransform?: boolean;
}

interface ParsedToken {
  rawKey: string;
  key: string;
  args: string[];
}

export function parseImageRequest(request: Request, config: AppConfig): CanonicalImageRequest {
  const url = new URL(request.url);
  const route = extractImageRoute(url.pathname);
  const decodedSource = decodeSource(route.sourcePath);
  const sourceUrl = parseSourceUrl(decodedSource);
  const encodedSource = base64UrlEncode(sourceUrl.href);
  const options = parseOptions(
    route.optionSegments,
    config,
    route.extension,
    route.allowNoTransform,
  );
  const canonicalOptions = canonicalizeOptions(options);
  const canonicalIdentity = `${canonicalOptions}/${encodedSource}`;

  return {
    signature: route.signature,
    sourceUrl,
    encodedSource,
    options,
    canonicalOptions,
    canonicalIdentity,
  };
}

export function parseOptions(
  optionSegments: string[] | string,
  config: AppConfig,
  extension?: string,
  allowNoTransform = false,
): TransformOptions {
  const segments = Array.isArray(optionSegments) ? optionSegments : [optionSegments];
  const values = new Map<string, string>();

  if (extension) {
    setOptionValue(values, "fmt", normalizeFormat(extension), "extension");
  }

  for (const token of parseOptionTokens(segments)) {
    applyOptionToken(token, values);
  }

  const dpr = parseDpr(values.get("dpr"));
  const width = parseOptionalDimension(values.get("w"), "width", config.maxOutputWidth, dpr);
  const height = parseOptionalDimension(values.get("h"), "height", config.maxOutputHeight, dpr);
  const fit = parseEnum(values.get("fit") ?? "contain", FIT_VALUES, "fit");
  const gravity = parseEnum(values.get("g") ?? "ce", GRAVITY_ANCHORS, "gravity");
  const rotate = parseRotate(values.get("rot") ?? "0");
  const filter = parseEnum(values.get("filter") ?? "none", FILTER_VALUES, "filter");
  const format = parseEnum(
    values.get("fmt") ?? (allowNoTransform ? "source" : "webp"),
    FORMAT_VALUES,
    "format",
  );
  if (format === "source" && !allowNoTransform) {
    throw new ProxyError(
      400,
      "invalid_option",
      "Source output format is only supported for plain source URLs without processing options.",
    );
  }
  const quality = parseQuality(values.get("q"), format);
  const watermark = parseWatermarkOptions(values);
  const cachebuster = parseCachebuster(values.get("cb"));
  const expires = parseExpires(values.get("exp"));

  if (
    !allowNoTransform &&
    !width &&
    !height &&
    dpr === 1 &&
    rotate === 0 &&
    filter === "none" &&
    format === "webp" &&
    !quality &&
    !watermark &&
    !cachebuster &&
    !expires
  ) {
    throw new ProxyError(
      400,
      "invalid_option",
      "At least one transformation option must be provided.",
    );
  }

  return {
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(dpr !== 1 ? { dpr } : {}),
    fit,
    gravity,
    rotate,
    filter,
    format,
    ...(quality ? { quality } : {}),
    ...(watermark ? { watermark } : {}),
    ...(cachebuster ? { cachebuster } : {}),
    ...(expires ? { expires } : {}),
  };
}

export function canonicalizeOptions(options: TransformOptions): string {
  const entries = [
    options.width ? `w:${options.width}` : undefined,
    options.height ? `h:${options.height}` : undefined,
    options.dpr && options.dpr !== 1 ? `dpr:${formatCanonicalNumber(options.dpr)}` : undefined,
    `rt:${canonicalResizeType(options.fit)}`,
    `g:${options.gravity ?? "ce"}`,
    `rot:${options.rotate}`,
    `filter:${options.filter}`,
    `f:${options.format}`,
    options.quality ? `q:${options.quality}` : undefined,
    options.watermark
      ? `wm:${formatCanonicalNumber(options.watermark.opacity)}:${options.watermark.position}:${options.watermark.xOffset}:${options.watermark.yOffset}:${formatCanonicalNumber(options.watermark.scale)}`
      : undefined,
    options.watermark?.sourceMode === "request" && options.watermark.encodedUrl
      ? `wmu:${options.watermark.encodedUrl}`
      : undefined,
    options.cachebuster ? `cb:${options.cachebuster}` : undefined,
    options.expires ? `exp:${options.expires}` : undefined,
  ].filter((entry): entry is string => Boolean(entry));
  return entries.join("/");
}

function extractImageRoute(pathname: string): ImageRoute {
  const routeMatch = pathname.match(/^\/([^/]+)\/(.+)$/);
  if (!routeMatch) {
    throw new ProxyError(
      404,
      "not_found",
      "Expected /<signature>/<processing-options>/<source-url>.",
    );
  }

  const [, signature, requestPath] = routeMatch as [string, string, string];
  const requestSegments = requestPath.split("/");
  const plainIndex = requestSegments.indexOf("plain");
  if (plainIndex >= 0) {
    if (plainIndex === requestSegments.length - 1) {
      throw new ProxyError(
        400,
        "invalid_request",
        "Plain source marker requires an absolute source URL.",
      );
    }
    const rawSource = requestSegments.slice(plainIndex + 1).join("/");
    const { sourcePath, extension } = splitPlainSourceExtension(rawSource);
    return {
      signature,
      optionSegments: requestSegments.slice(0, plainIndex),
      sourcePath,
      allowNoTransform: plainIndex === 0,
      ...(extension ? { extension } : {}),
    };
  }

  const firstSourceIndex = requestSegments.findIndex((segment) => !segment.includes(":"));
  if (firstSourceIndex <= 0) {
    throw new ProxyError(
      404,
      "not_found",
      "Expected /<signature>/<processing-options>/<source-url>.",
    );
  }

  const { sourcePath, extension } = splitEncodedSourceExtension(
    requestSegments.slice(firstSourceIndex).join(""),
  );
  return {
    signature,
    optionSegments: requestSegments.slice(0, firstSourceIndex),
    sourcePath,
    ...(extension ? { extension } : {}),
  };
}

function splitPlainSourceExtension(rawSource: string): { sourcePath: string; extension?: string } {
  const extensionIndex = rawSource.lastIndexOf("@");
  if (extensionIndex < 0) {
    return { sourcePath: rawSource };
  }

  const sourcePath = rawSource.slice(0, extensionIndex);
  const extension = rawSource.slice(extensionIndex + 1);
  if (!sourcePath || !extension) {
    throw new ProxyError(
      400,
      "invalid_request",
      "Plain source extension must use plain/<url>@<extension>.",
    );
  }
  return { sourcePath, extension };
}

function splitEncodedSourceExtension(rawSource: string): {
  sourcePath: string;
  extension?: string;
} {
  const extensionIndex = rawSource.lastIndexOf(".");
  if (extensionIndex < 0) {
    return { sourcePath: rawSource };
  }

  const sourcePath = rawSource.slice(0, extensionIndex);
  const extension = rawSource.slice(extensionIndex + 1);
  if (!sourcePath || !extension) {
    throw new ProxyError(
      400,
      "invalid_request",
      "Encoded source extension must use <encoded-source>.<extension>.",
    );
  }
  return { sourcePath, extension };
}

function parseOptionTokens(segments: string[]): ParsedToken[] {
  return segments.map((segment) => {
    const parts = segment.split(":");
    const rawKey = parts[0]?.toLowerCase() ?? "";
    if (!rawKey || parts.length < 2) {
      throw new ProxyError(400, "invalid_option", `Invalid imgproxy processing option: ${segment}`);
    }

    const key = OPTION_ALIASES.get(rawKey);
    if (!key) {
      if (UNSUPPORTED_OPTIONS.has(rawKey)) {
        throw new ProxyError(400, "unsupported_option", `Unsupported imgproxy option: ${rawKey}`);
      }
      throw new ProxyError(400, "unsupported_option", `Unsupported option: ${rawKey}`);
    }

    return { rawKey, key, args: parts.slice(1) };
  });
}

function applyOptionToken(token: ParsedToken, values: Map<string, string>): void {
  switch (token.key) {
    case "rs":
      applyResizeToken(token, values);
      return;
    case "size":
      applySizeToken(token, values);
      return;
    case "rt":
      applyResizingTypeToken(token, values);
      return;
    case "filter":
      applyFilterToken(token, values);
      return;
    case "grayscale":
      applyDirectFilterToken(token, values, "grayscale");
      return;
    case "sepia":
      applyDirectFilterToken(token, values, "sepia");
      return;
    case "blur":
      applyDirectFilterToken(token, values, "blur");
      return;
    case "sharpen":
      applyDirectFilterToken(token, values, "sharpen");
      return;
    case "fmt":
      applySingleValueToken(token, values, "fmt", normalizeFormat(token.args[0] ?? ""));
      return;
    case "wm":
      applyWatermarkToken(token, values);
      return;
    case "wmu":
      applyWatermarkUrlToken(token, values);
      return;
    default:
      applySingleValueToken(token, values, token.key, token.args[0] ?? "");
  }
}

function applySingleValueToken(
  token: ParsedToken,
  values: Map<string, string>,
  key: string,
  value: string,
): void {
  if (token.args.length !== 1 || value === "") {
    throw new ProxyError(
      400,
      "invalid_option",
      `Invalid argument count for option: ${token.rawKey}`,
    );
  }

  setOptionValue(values, key, value, token.rawKey);
}

function applyResizeToken(token: ParsedToken, values: Map<string, string>): void {
  if (token.args.length > 5) {
    throw new ProxyError(
      400,
      "invalid_option",
      "Resize option must use resize:<type>:<width>:<height>[:<enlarge>[:<extend>]].",
    );
  }

  const [rawType = "fit", rawWidth = "0", rawHeight = "0", rawEnlarge = "0", rawExtend = "0"] =
    token.args;
  if (isTruthyImgproxyFlag(rawEnlarge) || isTruthyImgproxyFlag(rawExtend)) {
    throw new ProxyError(
      400,
      "unsupported_option",
      "Resize enlarge and extend behavior is not supported.",
    );
  }

  setResizeType(values, rawType || "fit", token.rawKey);
  setDimensionIfProvided(values, "w", rawWidth, token.rawKey);
  setDimensionIfProvided(values, "h", rawHeight, token.rawKey);
}

function applySizeToken(token: ParsedToken, values: Map<string, string>): void {
  if (token.args.length > 4) {
    throw new ProxyError(
      400,
      "invalid_option",
      "Size option must use size:<width>:<height>[:<enlarge>[:<extend>]].",
    );
  }

  const [rawWidth = "0", rawHeight = "0", rawEnlarge = "0", rawExtend = "0"] = token.args;
  if (isTruthyImgproxyFlag(rawEnlarge) || isTruthyImgproxyFlag(rawExtend)) {
    throw new ProxyError(
      400,
      "unsupported_option",
      "Size enlarge and extend behavior is not supported.",
    );
  }

  setDimensionIfProvided(values, "w", rawWidth, token.rawKey);
  setDimensionIfProvided(values, "h", rawHeight, token.rawKey);
}

function applyResizingTypeToken(token: ParsedToken, values: Map<string, string>): void {
  if (token.args.length !== 1) {
    throw new ProxyError(
      400,
      "invalid_option",
      "Resizing type option must use resizing_type:<type>.",
    );
  }
  setResizeType(values, token.args[0]!, token.rawKey);
}

function applyWatermarkToken(token: ParsedToken, values: Map<string, string>): void {
  if (token.args.length > 5) {
    throw new ProxyError(
      400,
      "invalid_option",
      "Watermark option must use wm:<opacity>:<position>:<x_offset>:<y_offset>:<scale>.",
    );
  }
  const [
    opacity = `${DEFAULT_WATERMARK.opacity}`,
    position = DEFAULT_WATERMARK.position,
    xOffset = `${DEFAULT_WATERMARK.xOffset}`,
    yOffset = `${DEFAULT_WATERMARK.yOffset}`,
    scale = `${DEFAULT_WATERMARK.scale}`,
  ] = token.args;
  setOptionValue(
    values,
    "wm",
    [opacity, position, xOffset, yOffset, scale].join(":"),
    token.rawKey,
  );
}

function applyWatermarkUrlToken(token: ParsedToken, values: Map<string, string>): void {
  if (token.args.length !== 1 || token.args[0] === "") {
    throw new ProxyError(
      400,
      "invalid_option",
      "Watermark URL option must use wmu:<base64url-url>.",
    );
  }
  setOptionValue(values, "wmu", token.args[0]!, token.rawKey);
}

function applyFilterToken(token: ParsedToken, values: Map<string, string>): void {
  applySingleValueToken(token, values, "filter", token.args[0]?.toLowerCase() ?? "");
}

function applyDirectFilterToken(
  token: ParsedToken,
  values: Map<string, string>,
  filter: FilterOption,
): void {
  if (token.args.length > 1) {
    throw new ProxyError(
      400,
      "invalid_option",
      `Invalid argument count for option: ${token.rawKey}`,
    );
  }
  const value = token.args[0] ?? "1";
  if (!isTruthyImgproxyFlag(value)) {
    if (value === "0" || value.toLowerCase() === "f" || value.toLowerCase() === "false") {
      return;
    }
    throw new ProxyError(400, "invalid_option", `Invalid value for option: ${token.rawKey}`);
  }
  setOptionValue(values, "filter", filter, token.rawKey);
}

function setResizeType(values: Map<string, string>, rawType: string, rawKey: string): void {
  const fit = RESIZE_FIT_ALIASES.get(rawType.toLowerCase());
  if (!fit) {
    throw new ProxyError(400, "invalid_option", `Invalid resizing type: ${rawType}`);
  }
  setOptionValue(values, "fit", fit, rawKey);
}

function setDimensionIfProvided(
  values: Map<string, string>,
  key: string,
  value: string,
  rawKey: string,
): void {
  if (!value || value === "0") {
    return;
  }
  setOptionValue(values, key, value, rawKey);
}

function setOptionValue(
  values: Map<string, string>,
  key: string,
  value: string,
  rawKey: string,
): void {
  if (values.has(key)) {
    throw new ProxyError(400, "invalid_option", `Duplicate option: ${rawKey}`);
  }
  values.set(key, value);
}

function decodeSource(sourcePath: string): string {
  const rawSource = decodeURIComponent(sourcePath);
  if (rawSource.startsWith("http://") || rawSource.startsWith("https://")) {
    return rawSource;
  }

  try {
    return base64UrlDecode(sourcePath);
  } catch {
    throw new ProxyError(
      400,
      "invalid_request",
      "Source URL must use plain/<url> or a base64url encoded URL.",
    );
  }
}

function parseSourceUrl(value: string): URL {
  try {
    return new URL(value);
  } catch {
    throw new ProxyError(400, "invalid_request", "Source URL is not a valid absolute URL.");
  }
}

function parseWatermarkOptions(values: Map<string, string>): TransformOptions["watermark"] {
  const rawWatermark = values.get("wm");
  const rawWatermarkUrl = values.get("wmu");
  if (!rawWatermark && !rawWatermarkUrl) {
    return undefined;
  }

  const [rawOpacity, rawPosition, rawXOffset, rawYOffset, rawScale] = (rawWatermark ?? "").split(
    ":",
  );
  const opacity = parseWatermarkNumber(
    rawOpacity || `${DEFAULT_WATERMARK.opacity}`,
    "watermark opacity",
    0,
    1,
  );
  const position = parseEnum(
    rawPosition || DEFAULT_WATERMARK.position,
    WATERMARK_POSITIONS,
    "watermark position",
  );
  const xOffset = parseWatermarkInteger(
    rawXOffset || `${DEFAULT_WATERMARK.xOffset}`,
    "watermark x offset",
  );
  const yOffset = parseWatermarkInteger(
    rawYOffset || `${DEFAULT_WATERMARK.yOffset}`,
    "watermark y offset",
  );
  const scale = parseWatermarkNumber(
    rawScale || `${DEFAULT_WATERMARK.scale}`,
    "watermark scale",
    0,
    1,
  );

  if (!rawWatermarkUrl) {
    return { opacity, position, xOffset, yOffset, scale, sourceMode: "static" };
  }

  const decodedUrl = decodeWatermarkUrl(rawWatermarkUrl);
  return {
    opacity,
    position,
    xOffset,
    yOffset,
    scale,
    sourceMode: "request",
    url: decodedUrl,
    encodedUrl: base64UrlEncode(decodedUrl.href),
  };
}

function decodeWatermarkUrl(value: string): URL {
  let decoded: string;
  try {
    decoded = base64UrlDecode(value);
  } catch {
    throw new ProxyError(
      400,
      "invalid_option",
      "Watermark URL must be a base64url encoded absolute URL.",
    );
  }
  try {
    return new URL(decoded);
  } catch {
    throw new ProxyError(
      400,
      "invalid_option",
      "Watermark URL must decode to a valid absolute URL.",
    );
  }
}

function parseWatermarkNumber(value: string, name: string, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new ProxyError(
      400,
      "invalid_option",
      `${name} must be a number between ${min} and ${max}.`,
    );
  }
  return normalizeNumber(parsed);
}

function parseWatermarkInteger(value: string, name: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 4096) {
    throw new ProxyError(400, "invalid_option", `${name} must be an integer between 0 and 4096.`);
  }
  return parsed;
}

function parseDpr(value: string | undefined): number {
  if (value === undefined) {
    return 1;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0.1 || parsed > 4) {
    throw new ProxyError(400, "invalid_option", "dpr must be a number between 0.1 and 4.");
  }
  return normalizeNumber(parsed);
}

function parseCachebuster(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!/^[A-Za-z0-9._~-]{1,128}$/.test(value)) {
    throw new ProxyError(400, "invalid_option", "cachebuster must be 1-128 URL-safe characters.");
  }
  return value;
}

function parseExpires(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new ProxyError(400, "invalid_option", "expires must be a positive Unix timestamp.");
  }
  return parsed;
}

function normalizeNumber(value: number): number {
  return Number(value.toFixed(4));
}

function formatCanonicalNumber(value: number): string {
  return normalizeNumber(value).toString();
}

function parseOptionalDimension(
  value: string | undefined,
  name: string,
  max: number,
  dpr: number,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ProxyError(400, "invalid_option", `${name} must be an integer greater than 0.`);
  }
  if (scaleDimension(parsed, dpr) > max) {
    throw new ProxyError(
      400,
      "invalid_option",
      `${name} multiplied by dpr must be no greater than ${max}.`,
    );
  }
  return parsed;
}

function scaleDimension(value: number, dpr: number): number {
  return Math.max(1, Math.round(value * dpr));
}

function parseQuality(value: string | undefined, format: OutputFormat): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (format !== "jpeg") {
    throw new ProxyError(
      400,
      "unsupported_option",
      "Quality is supported only for jpeg output with the current encoder.",
    );
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
    throw new ProxyError(400, "invalid_option", "quality must be an integer between 1 and 100.");
  }
  return parsed;
}

function parseRotate(value: string): 0 | 90 | 180 | 270 {
  const parsed = Number(value);
  if (parsed === 0 || parsed === 90 || parsed === 180 || parsed === 270) {
    return parsed;
  }
  throw new ProxyError(400, "invalid_option", "rotation must be one of 0, 90, 180, or 270.");
}

function parseEnum<T extends string>(value: string, allowed: Set<T>, name: string): T {
  if (allowed.has(value as T)) {
    return value as T;
  }
  throw new ProxyError(400, "invalid_option", `Invalid ${name}: ${value}`);
}

function normalizeFormat(value: string): string {
  const normalized = value.toLowerCase();
  return normalized === "jpg" ? "jpeg" : normalized;
}

function canonicalResizeType(fit: FitMode): string {
  switch (fit) {
    case "contain":
      return "fit";
    case "cover":
      return "fill";
    case "fill":
      return "force";
    case "inside":
      return "auto";
  }
}

function isTruthyImgproxyFlag(value: string): boolean {
  return value === "1" || value.toLowerCase() === "t" || value.toLowerCase() === "true";
}
