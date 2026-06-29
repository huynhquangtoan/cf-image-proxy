export type SigningMode = "development" | "optional" | "required";
export type FitMode = "contain" | "cover" | "fill" | "inside";
export type OutputFormat = "png" | "jpeg" | "webp";
export type FilterOption = "none" | "grayscale" | "sepia" | "blur" | "sharpen";
export type WatermarkPosition =
  "ce" | "no" | "so" | "ea" | "we" | "noea" | "nowe" | "soea" | "sowe";
export type WatermarkSourceMode = "static" | "request";

export interface AppConfig {
  signingMode: SigningMode;
  signingSecret?: string;
  allowedSourceHosts: string[];
  watermarkUrl?: URL;
  allowedWatermarkHosts: string[];
  cacheTtlSeconds: number;
  maxInputBytes: number;
  maxOutputWidth: number;
  maxOutputHeight: number;
  maxRedirects: number;
  fetchTimeoutMs: number;
}

export interface WatermarkOptions {
  opacity: number;
  position: WatermarkPosition;
  xOffset: number;
  yOffset: number;
  scale: number;
  sourceMode: WatermarkSourceMode;
  url?: URL;
  encodedUrl?: string;
}

export interface TransformOptions {
  width?: number;
  height?: number;
  fit: FitMode;
  rotate: 0 | 90 | 180 | 270;
  filter: FilterOption;
  format: OutputFormat;
  quality?: number;
  watermark?: WatermarkOptions;
}

export interface CanonicalImageRequest {
  signature: string;
  sourceUrl: URL;
  encodedSource: string;
  options: TransformOptions;
  canonicalOptions: string;
  canonicalIdentity: string;
}

export interface SourceImage {
  bytes: Uint8Array;
  contentType: string;
  finalUrl: string;
  etag?: string;
  lastModified?: string;
}

export type WatermarkImage = SourceImage;

export interface TransformedImage {
  bytes: Uint8Array;
  contentType: string;
}
