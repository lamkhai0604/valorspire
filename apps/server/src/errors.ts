export type ErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "NOT_FOUND"
  | "FLOOR_LOCKED"
  | "SQUAD_INVALID"
  | "HERO_UNAVAILABLE"
  | "NOT_READY"
  | "IDEMPOTENCY_CONFLICT"
  | "AUTO_ACTIVE"
  | "FLOOR_CLEARED"
  | "SOULS_NEEDED"
  | "RESERVES_FULL"
  | "GACHA_LOCKED"
  | "NOT_IMPLEMENTED";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  EMAIL_TAKEN: 409,
  INVALID_CREDENTIALS: 401,
  NOT_FOUND: 404,
  FLOOR_LOCKED: 403,
  SQUAD_INVALID: 400,
  HERO_UNAVAILABLE: 409,
  NOT_READY: 409,
  IDEMPOTENCY_CONFLICT: 409,
  AUTO_ACTIVE: 409,
  FLOOR_CLEARED: 409,
  SOULS_NEEDED: 409,
  RESERVES_FULL: 409,
  GACHA_LOCKED: 403,
  NOT_IMPLEMENTED: 501,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}
