export type ErrorCode =
  | "not_found"
  | "method_not_allowed"
  | "invalid_request"
  | "invalid_option"
  | "unsupported_option"
  | "invalid_signature"
  | "expired_request"
  | "missing_secret"
  | "unsafe_source_url"
  | "unsafe_watermark_url"
  | "source_fetch_failed"
  | "source_too_large"
  | "non_image_source"
  | "missing_watermark_url"
  | "watermark_fetch_failed"
  | "watermark_too_large"
  | "watermark_non_image"
  | "watermark_missing"
  | "decode_failed"
  | "transform_failed";

export class ProxyError extends Error {
  readonly status: number;
  readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode, message: string) {
    super(message);
    this.name = "ProxyError";
    this.status = status;
    this.code = code;
  }
}

export function isProxyError(error: unknown): error is ProxyError {
  return error instanceof ProxyError;
}
