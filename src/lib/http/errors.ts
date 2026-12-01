export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INELIGIBLE"
  | "LIMIT_REACHED"
  | "UNAVAILABLE"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INELIGIBLE: 403,
  LIMIT_REACHED: 409,
  UNAVAILABLE: 503,
  INTERNAL: 500,
};

/** Domain error with a safe, user-presentable message. Never wrap raw provider errors. */
export class AppError extends Error {
  override name = "AppError";
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export const notFound = (what = "Not found") => new AppError("NOT_FOUND", what);
export const forbidden = (why = "You don't have access to this") => new AppError("FORBIDDEN", why);
