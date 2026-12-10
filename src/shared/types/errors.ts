export type AppErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_NOT_CONFIRMED'
  | 'EMAIL_ALREADY_REGISTERED'
  | 'WEAK_PASSWORD'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'UNAUTHENTICATED'
  | 'ESTABLISHMENT_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'SCHEDULE_CONFLICT'
  | 'DUPLICATE_CATEGORY'
  | 'DUPLICATE_PRODUCT_CODE'
  | 'INACTIVE_CATEGORY'
  | 'INACTIVE_PRODUCT'
  | 'INSUFFICIENT_STOCK'
  | 'HISTORICAL_REFERENCE_LOCKED'
  | 'SALE_ALREADY_CANCELLED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'IMPORT_CONFLICT'
  | 'EMPTY_EXPORT'
  | 'NOT_FOUND'
  | 'CONFIG_ERROR'
  | 'UNKNOWN_ERROR';

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly causeError?: unknown;

  constructor(code: AppErrorCode, message: string, causeError?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.causeError = causeError;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
