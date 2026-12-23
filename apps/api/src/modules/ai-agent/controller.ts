import { Request, Response } from "express";
import * as aiService from "./service";
import { asyncHandler, ApiError } from "../../lib/errors";

export const chat = asyncHandler(async (req: Request, res: Response) =>
  res.json(await aiService.processConversation(req.user!.id, req.body)),
);
export const toolCall = asyncHandler(async (req: Request, res: Response) =>
  res.json(await aiService.handleToolCall(req.user!.id, req.body)),
);
export const confirmAction = asyncHandler(async (req: Request, res: Response) =>
  res.json(await aiService.confirmPendingAction(req.user!.id, req.body.token)),
);
export const getAnalytics = asyncHandler(async (req: Request, res: Response) =>
  res.json(await aiService.getAnalytics(req.user!.id)),
);

export const listConversations = asyncHandler(
  async (req: Request, res: Response) =>
    res.json(await aiService.listConversations(req.user!.id)),
);
export const getConversation = asyncHandler(
  async (req: Request, res: Response) =>
    res.json(await aiService.getConversation(req.user!.id, req.params.id)),
);

export const transcribeVoice = asyncHandler(
  async (req: Request, res: Response) => {
    const file = req.file;
    if (!file)
      throw ApiError.badRequest("Choose a voice recording to transcribe.");
    res.json(
      await aiService.transcribeVoiceNote(
        req.user!.id,
        file.buffer,
        file.mimetype,
      ),
    );
  },
);
