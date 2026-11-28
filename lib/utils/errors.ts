/**
 * Expected business-rule errors (bad input, invalid state transitions, etc.).
 * handleApiError turns these into a 4xx response with the message shown to the user.
 */
export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}
