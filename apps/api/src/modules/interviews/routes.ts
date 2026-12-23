import { Router } from "express";
import { validate, validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";
import {
  createInterviewSchema,
  updateInterviewSchema,
  generateQuestionsSchema,
} from "./schema";

const router = Router();
router.param("id", validateCuidParam("id"));

router.use(requireAuth);

router.get("/", controller.listInterviews);
router.post("/", validate(createInterviewSchema), controller.createInterview);
router.patch(
  "/:id",
  validate(updateInterviewSchema),
  controller.updateInterview,
);
router.delete("/:id", controller.deleteInterview);
router.post(
  "/generate-questions",
  validate(generateQuestionsSchema),
  controller.generateQuestions,
);

export default router;
