import { Request, Response } from "express";
import * as postingService from "./service";
import { asyncHandler } from "../../lib/errors";
import { getPlatformsQuerySchema } from "./schema";

export const listPostings = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await postingService.listPostings(req.user!.id);
    res.json({ postings: result });
  },
);

export const generatePosting = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await postingService.generatePosting(req.user!.id, req.body);
    res.status(201).json(result);
  },
);

export const getPlatforms = asyncHandler(
  async (req: Request, res: Response) => {
    const query = getPlatformsQuerySchema.parse(req.query);
    const result = await postingService.getPlatforms(req.user!.id, query.jobId);
    res.json(result);
  },
);
