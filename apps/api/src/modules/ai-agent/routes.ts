import { Router } from "express";
import multer from "multer";
import { ApiError } from "../../lib/errors";
import { validate, validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";
import {
  conversationSchema,
  toolCallSchema,
  confirmationSchema,
} from "./schema";

const router = Router();
const voiceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) =>
    file.mimetype.toLowerCase().startsWith("audio/")
      ? callback(null, true)
      : callback(
          ApiError.badRequest("The voice note must be an audio recording"),
        ),
});
router.param("id", validateCuidParam("id"));

router.use(requireAuth);
router.post("/chat", validate(conversationSchema), controller.chat);
router.post(
  "/transcribe-audio",
  voiceUpload.single("audio"),
  controller.transcribeVoice,
);
router.post("/tool-call", validate(toolCallSchema), controller.toolCall);
router.post("/confirm", validate(confirmationSchema), controller.confirmAction);
router.get("/analytics", controller.getAnalytics);
router.get("/conversations", controller.listConversations);
router.get("/conversations/:id", controller.getConversation);
export default router;
