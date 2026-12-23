import { Router } from "express";
import { validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";

const router = Router();
router.param("jobId", validateCuidParam("jobId"));

router.use(requireAuth);

router.get("/", controller.getGlobalAnalytics);
router.get("/job/:jobId", controller.getJobAnalytics);
router.get("/ai", controller.getAIAnalytics);

export default router;
