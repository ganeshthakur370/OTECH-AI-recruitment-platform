import { Request, Response } from "express";
import * as interviewService from "./service";
import { asyncHandler } from "../../lib/errors";

export const listInterviews = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await interviewService.listInterviews(req.user!.id);
    res.json({ interviews: result });
  },
);

export const createInterview = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await interviewService.createInterview(
      req.user!.id,
      req.body,
    );
    res.status(201).json(result);
  },
);

export const updateInterview = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await interviewService.updateInterview(
      req.user!.id,
      req.params.id,
      req.body,
    );
    res.json(result);
  },
);

export const generateQuestions = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await interviewService.generateQuestions(
      req.user!.id,
      req.body,
    );
    res.json(result);
  },
);

export const deleteInterview = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await interviewService.deleteInterview(
      req.user!.id,
      req.params.id,
    );
    res.json(result);
  },
);
