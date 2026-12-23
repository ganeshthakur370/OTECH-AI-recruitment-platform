import { Router } from "express";
import { validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";

const router = Router();
router.param("id", validateCuidParam("id"));

router.use(requireAuth);

router.get("/", controller.listNotifications);
router.patch("/mark-read/:id", controller.markRead);
router.patch("/mark-all-read", controller.markAllRead);

export default router;
