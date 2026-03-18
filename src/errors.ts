export type ToolErrorCode =
  | "VALIDATION_ERROR"
  | "AUTH_REQUIRED"
  | "CONFIRMATION_REQUIRED"
  | "DOM_CHANGED"
  | "NOT_FOUND"
  | "ACTION_BLOCKED"
  | "NETWORK_ERROR"
  | "RATE_LIMITED"
  | "UNSUPPORTED"
  | "INTERNAL_ERROR";

export class ToolError extends Error {
  readonly code: ToolErrorCode;
  readonly details?: unknown;

  constructor(code: ToolErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ToolError";
    this.code = code;
    this.details = details;
  }

  toJSON(): { code: ToolErrorCode; message: string; details?: unknown } {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

export function errorToResponse(error: unknown): { ok: false; error: { code: ToolErrorCode; message: string; details?: unknown } } {
  if (error instanceof ToolError) {
    return { ok: false, error: error.toJSON() };
  }

  if (error instanceof Error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: error.message,
      },
    };
  }

  return {
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "Unknown error",
      details: error,
    },
  };
}
