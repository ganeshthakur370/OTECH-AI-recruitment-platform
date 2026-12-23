import { Request, Response } from "express";
import * as evaluationService from "./service";
import { evaluationFilterSchema } from "./schema";
import { asyncHandler } from "../../lib/errors";

export const listEvaluations = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await evaluationService.listEvaluations(
      req.user!.id,
      evaluationFilterSchema.parse(req.query),
    );
    res.json(result);
  },
);

export const createEvaluation = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await evaluationService.createEvaluation(
      req.user!.id,
      req.body,
    );
    res.status(201).json(result);
  },
);

export const getEvaluation = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await evaluationService.getEvaluation(
      req.user!.id,
      req.params.id,
    );
    res.json(result);
  },
);
