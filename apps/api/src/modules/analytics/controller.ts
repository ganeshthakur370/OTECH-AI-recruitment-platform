import { Request, Response } from "express";
import * as analyticsService from "./service";
import { asyncHandler } from "../../lib/errors";

export const getGlobalAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await analyticsService.getRecruitmentAnalytics(req.user!.id);
    res.json(result);
  },
);

export const getJobAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await analyticsService.getJobAnalytics(
      req.user!.id,
      req.params.jobId,
    );
    res.json(result);
  },
);

export const getAIAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await analyticsService.getAIAnalytics(req.user!.id);
    res.json(result);
  },
);
