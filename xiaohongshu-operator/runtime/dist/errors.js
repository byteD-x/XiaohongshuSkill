export class ToolError extends Error {
    code;
    details;
    constructor(code, message, details) {
        super(message);
        this.name = "ToolError";
        this.code = code;
        this.details = details;
    }
    toJSON() {
        return {
            code: this.code,
            message: this.message,
            details: this.details,
        };
    }
}
export function errorToResponse(error) {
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
