import {
  PhotonImage,
  SamplingFilter,
  box_blur,
  crop,
  grayscale,
  resize,
  rotate,
  sepia,
  sharpen,
  watermark as overlayWatermark,
} from "@cf-wasm/photon";

import { ProxyError } from "./errors";
import type {
  SourceImage,
  TransformOptions,
  TransformedImage,
  WatermarkImage,
  WatermarkOptions,
} from "./types";

export function transformImage(
  source: SourceImage,
  options: TransformOptions,
  watermark?: WatermarkImage,
): TransformedImage {
  const ownedImages: PhotonImage[] = [];
  let current: PhotonImage | undefined;

  try {
    current = PhotonImage.new_from_byteslice(source.bytes);
    ownedImages.push(current);

    current = resizeAndCropIfNeeded(current, options, ownedImages);

    if (options.rotate !== 0) {
      current = rotate(current, options.rotate);
      ownedImages.push(current);
    }

    applyFilter(current, options.filter);
    applyWatermarkIfNeeded(current, options.watermark, watermark, ownedImages);

    const bytes = encodeOutput(current, options);
    return {
      bytes,
      contentType: contentTypeForFormat(options.format),
    };
  } catch (error) {
    if (error instanceof ProxyError) {
      throw error;
    }
    throw new ProxyError(422, "decode_failed", "Source image could not be decoded or transformed.");
  } finally {
    for (const image of new Set(ownedImages)) {
      image.free();
    }
  }
}

function resizeAndCropIfNeeded(
  image: PhotonImage,
  options: TransformOptions,
  ownedImages: PhotonImage[],
): PhotonImage {
  if (!options.width && !options.height) {
    return image;
  }

  const sourceWidth = image.get_width();
  const sourceHeight = image.get_height();
  const dimensions = targetDimensions(sourceWidth, sourceHeight, options);
  const resized = resize(image, dimensions.width, dimensions.height, SamplingFilter.Lanczos3);
  ownedImages.push(resized);

  if (options.fit === "cover" && options.width && options.height) {
    const left = Math.max(0, Math.floor((resized.get_width() - options.width) / 2));
    const top = Math.max(0, Math.floor((resized.get_height() - options.height) / 2));
    const cropped = crop(
      resized,
      left,
      top,
      Math.min(resized.get_width(), left + options.width),
      Math.min(resized.get_height(), top + options.height),
    );
    ownedImages.push(cropped);
    return cropped;
  }

  return resized;
}

function targetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  options: TransformOptions,
): { width: number; height: number } {
  if (options.fit === "fill") {
    return {
      width: options.width ?? sourceWidth,
      height: options.height ?? sourceHeight,
    };
  }

  if (options.width && options.height) {
    const widthRatio = options.width / sourceWidth;
    const heightRatio = options.height / sourceHeight;
    const ratio =
      options.fit === "cover"
        ? Math.max(widthRatio, heightRatio)
        : Math.min(widthRatio, heightRatio);
    return {
      width: Math.max(1, Math.round(sourceWidth * ratio)),
      height: Math.max(1, Math.round(sourceHeight * ratio)),
    };
  }

  if (options.width) {
    return {
      width: options.width,
      height: Math.max(1, Math.round((sourceHeight * options.width) / sourceWidth)),
    };
  }

  const height = options.height ?? sourceHeight;
  return {
    width: Math.max(1, Math.round((sourceWidth * height) / sourceHeight)),
    height,
  };
}

function applyFilter(image: PhotonImage, filter: TransformOptions["filter"]): void {
  switch (filter) {
    case "none":
      return;
    case "grayscale":
      grayscale(image);
      return;
    case "sepia":
      sepia(image);
      return;
    case "blur":
      box_blur(image);
      return;
    case "sharpen":
      sharpen(image);
      return;
  }
}

function applyWatermarkIfNeeded(
  base: PhotonImage,
  options: WatermarkOptions | undefined,
  watermark: WatermarkImage | undefined,
  ownedImages: PhotonImage[],
): void {
  if (!options) {
    return;
  }
  if (!watermark) {
    throw new ProxyError(
      422,
      "watermark_missing",
      "Watermark image was not provided for transformation.",
    );
  }

  let overlay = PhotonImage.new_from_byteslice(watermark.bytes);
  ownedImages.push(overlay);

  if (options.scale > 0) {
    overlay = resizeWatermark(base, overlay, options.scale, ownedImages);
  }
  if (options.opacity < 1) {
    overlay = applyWatermarkOpacity(overlay, options.opacity, ownedImages);
  }

  const coordinates = watermarkCoordinates(base, overlay, options);
  overlayWatermark(base, overlay, BigInt(coordinates.x), BigInt(coordinates.y));
}

function resizeWatermark(
  base: PhotonImage,
  overlay: PhotonImage,
  scale: number,
  ownedImages: PhotonImage[],
): PhotonImage {
  const targetWidth = Math.max(1, Math.round(base.get_width() * scale));
  const targetHeight = Math.max(
    1,
    Math.round((overlay.get_height() * targetWidth) / overlay.get_width()),
  );
  const resized = resize(overlay, targetWidth, targetHeight, SamplingFilter.Lanczos3);
  ownedImages.push(resized);
  return resized;
}

function applyWatermarkOpacity(
  overlay: PhotonImage,
  opacity: number,
  ownedImages: PhotonImage[],
): PhotonImage {
  const pixels = overlay.get_raw_pixels();
  for (let index = 3; index < pixels.length; index += 4) {
    pixels[index] = Math.round((pixels[index] ?? 255) * opacity);
  }
  const adjusted = new PhotonImage(pixels, overlay.get_width(), overlay.get_height());
  ownedImages.push(adjusted);
  return adjusted;
}

function watermarkCoordinates(
  base: PhotonImage,
  overlay: PhotonImage,
  options: WatermarkOptions,
): { x: number; y: number } {
  const baseWidth = base.get_width();
  const baseHeight = base.get_height();
  const watermarkWidth = overlay.get_width();
  const watermarkHeight = overlay.get_height();

  const x = horizontalCoordinate(options.position, baseWidth, watermarkWidth, options.xOffset);
  const y = verticalCoordinate(options.position, baseHeight, watermarkHeight, options.yOffset);
  return {
    x: clampCoordinate(x, baseWidth),
    y: clampCoordinate(y, baseHeight),
  };
}

function horizontalCoordinate(
  position: WatermarkOptions["position"],
  baseWidth: number,
  watermarkWidth: number,
  offset: number,
): number {
  if (position === "no" || position === "so" || position === "ce") {
    return Math.round((baseWidth - watermarkWidth) / 2) + offset;
  }
  if (position === "we" || position === "nowe" || position === "sowe") {
    return offset;
  }
  return baseWidth - watermarkWidth - offset;
}

function verticalCoordinate(
  position: WatermarkOptions["position"],
  baseHeight: number,
  watermarkHeight: number,
  offset: number,
): number {
  if (position === "ea" || position === "we" || position === "ce") {
    return Math.round((baseHeight - watermarkHeight) / 2) + offset;
  }
  if (position === "no" || position === "noea" || position === "nowe") {
    return offset;
  }
  return baseHeight - watermarkHeight - offset;
}

function clampCoordinate(value: number, size: number): number {
  return Math.max(0, Math.min(size - 1, value));
}

function encodeOutput(image: PhotonImage, options: TransformOptions): Uint8Array {
  switch (options.format) {
    case "png":
      return image.get_bytes();
    case "jpeg":
      return image.get_bytes_jpeg(options.quality ?? 85);
    case "webp":
      return image.get_bytes_webp();
  }
}

function contentTypeForFormat(format: TransformOptions["format"]): string {
  switch (format) {
    case "png":
      return "image/png";
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
  }
}
