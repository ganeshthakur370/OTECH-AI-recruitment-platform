import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ApiError } from "../lib/errors";

export function validate(
  schema: z.ZodType,
  source: "body" | "query" | "params" = "body",
) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const result = schema.parse(req[source]);
      const target = req as unknown as {
        body: unknown;
        query: unknown;
        params: unknown;
      };
      target[source] = result;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function validateCuidParam(paramName: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const value = req.params[paramName];
    if (!z.string().cuid().safeParse(value).success) {
      next(ApiError.badRequest(`Invalid ${paramName} identifier`));
      return;
    }
    next();
  };
}
