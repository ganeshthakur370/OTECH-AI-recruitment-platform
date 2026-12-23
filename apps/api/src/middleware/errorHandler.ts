import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { ApiError } from "../lib/errors";
import { logger } from "../lib/logger";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (
    err &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name?: string }).name === "MulterError"
  ) {
    const multerError = err as { code?: string };
    const message =
      multerError.code === "LIMIT_FILE_SIZE"
        ? "An uploaded file exceeds the configured size limit"
        : "The upload exceeds configured file or field limits";
    return res
      .status(413)
      .json({ error: { code: "UPLOAD_LIMIT_EXCEEDED", message } });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: err.issues.map((e) => ({
          path: e.path.join("."),
          message: e.message,
        })),
      },
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  if (err && typeof err === "object" && "code" in err) {
    const e = err as { code: string; message?: string };
    if (e.code === "P2002") {
      return res.status(409).json({
        error: { code: "CONFLICT", message: "Resource already exists" },
      });
    }
    if (e.code === "P2025") {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: "Resource not found" },
      });
    }
  }

  logger.error({ err }, "Unhandled error");
  return res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
}
