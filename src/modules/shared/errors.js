// Every expected failure carries a stable `code`. The UI translates the code,
// the server maps it to an HTTP status, and the error log groups by it.
export class AppError extends Error {
  constructor(code, message = code, details = undefined) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }
}

export const HTTP_STATUS = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  ALREADY_SENT: 409,
  ALREADY_PROCESSED: 409,
  EMAIL_TAKEN: 409,
  SAME_PERSON: 422,
  PAYLOAD_TOO_LARGE: 413,
}

// Anything not listed above and not INTERNAL is a validation failure.
export const httpStatus = (code) => HTTP_STATUS[code] ?? (code === 'INTERNAL' ? 500 : 422)

export const fail = (code, message, details) => {
  throw new AppError(code, message, details)
}
