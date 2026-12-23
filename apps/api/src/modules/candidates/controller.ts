import { Request, Response } from "express";
import * as candidateService from "./service";
import { asyncHandler } from "../../lib/errors";
import {
  candidateFilterSchema,
  compareCandidatesSchema,
  candidateNoteSchema,
  bulkUpdateStageSchema,
} from "./schema";
import { z } from "zod";

export const listCandidates = asyncHandler(
  async (req: Request, res: Response) =>
    res.json(
      await candidateService.listCandidates(
        req.user!.id,
        candidateFilterSchema.parse(req.query),
      ),
    ),
);
export const createCandidate = asyncHandler(
  async (req: Request, res: Response) =>
    res
      .status(201)
      .json(await candidateService.createCandidate(req.user!.id, req.body)),
);
export const setCandidateSaved = asyncHandler(
  async (req: Request, res: Response) => {
    const isSaved = z.object({ isSaved: z.boolean() }).parse(req.body).isSaved;
    res.json(
      await candidateService.setCandidateSaved(
        req.user!.id,
        req.params.id,
        isSaved,
      ),
    );
  },
);
export const deleteCandidate = asyncHandler(
  async (req: Request, res: Response) =>
    res.json(
      await candidateService.deleteCandidate(req.user!.id, req.params.id),
    ),
);
export const getCandidate = asyncHandler(async (req: Request, res: Response) =>
  res.json(await candidateService.getCandidate(req.user!.id, req.params.id)),
);
export const getOtherJobMatches = asyncHandler(
  async (req: Request, res: Response) =>
    res.json({
      matches: await candidateService.findOtherJobMatches(
        req.user!.id,
        req.params.id,
      ),
    }),
);
export const addCandidateNote = asyncHandler(
  async (req: Request, res: Response) => {
    const input = candidateNoteSchema.parse(req.body);
    res
      .status(201)
      .json(
        await candidateService.addCandidateNote(
          req.user!.id,
          req.params.id,
          input.content,
        ),
      );
  },
);
export const updateStage = asyncHandler(async (req: Request, res: Response) =>
  res.json(
    await candidateService.updateStage(req.user!.id, req.params.id, req.body),
  ),
);
export const bulkUpdateStage = asyncHandler(
  async (req: Request, res: Response) => {
    const input = bulkUpdateStageSchema.parse(req.body);
    res.json(
      await candidateService.bulkUpdateStage(req.user!.id, input.updates),
    );
  },
);
export const compareCandidates = asyncHandler(
  async (req: Request, res: Response) => {
    const input = compareCandidatesSchema.parse(req.query);
    res.json({
      candidates: await candidateService.compareCandidates(
        req.user!.id,
        input.candidates,
      ),
    });
  },
);
