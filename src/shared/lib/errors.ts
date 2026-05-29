/**
 * ClientError marks intentional, user-facing errors whose message is safe to
 * expose in API responses. Throw ClientError in service/model code when the
 * error is caused by invalid input or a business-rule violation that the caller
 * needs to act on (e.g. "insufficient credits", "invalid pairing token").
 *
 * Do NOT throw ClientError for unexpected failures (DB errors, network errors).
 * Those should propagate as plain Errors and be sanitised by getApiErrorMessage.
 */
export class ClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClientError';
  }
}

/**
 * Returns a response-safe error message.
 *
 * - ClientError: returns error.message directly (intentional, user-facing).
 * - Any other error: logs it server-side and returns the provided fallback.
 *   This prevents DB query text, file paths, or auth details from leaking to
 *   clients via unexpected exception messages.
 */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ClientError) {
    return error.message;
  }
  console.error('[api error]', error);
  return fallback;
}
