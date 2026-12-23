import { Request, Response } from "express";
import * as jobService from "./service";
import { asyncHandler } from "../../lib/errors";
import { jobListSchema } from "./schema";

export const listJobs = asyncHandler(async (req: Request, res: Response) =>
  res.json(
    await jobService.listJobs(req.user!.id, jobListSchema.parse(req.query)),
  ),
);
export const getJob = asyncHandler(async (req: Request, res: Response) =>
  res.json(await jobService.getJob(req.user!.id, req.params.id)),
);
export const createJob = asyncHandler(async (req: Request, res: Response) =>
  res.status(201).json(await jobService.createJob(req.user!.id, req.body)),
);
export const updateJob = asyncHandler(async (req: Request, res: Response) =>
  res.json(await jobService.updateJob(req.user!.id, req.params.id, req.body)),
);
export const deleteJob = asyncHandler(async (req: Request, res: Response) =>
  res.json(await jobService.deleteJob(req.user!.id, req.params.id)),
);
export const updateRequirements = asyncHandler(
  async (req: Request, res: Response) =>
    res.json(
      await jobService.updateRequirements(
        req.user!.id,
        req.params.id,
        req.body,
      ),
    ),
);
export const getStats = asyncHandler(async (req: Request, res: Response) =>
  res.json(await jobService.getStats(req.user!.id)),
);
