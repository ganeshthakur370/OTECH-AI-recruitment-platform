import { Request, Response } from "express";
import * as notificationService from "./service";
import { asyncHandler } from "../../lib/errors";

export const listNotifications = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await notificationService.listNotifications(req.user!.id);
    res.json(result);
  },
);

export const markRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.markRead(
    req.user!.id,
    req.params.id,
  );
  res.json(result);
});

export const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  await notificationService.markAllRead(req.user!.id);
  res.json({ ok: true });
});
