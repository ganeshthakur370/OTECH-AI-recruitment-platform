import { Router } from "express";
import { validate, validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";
import { createEvaluationSchema, evaluationFilterSchema } from "./schema";

const router = Router();
router.param("id", validateCuidParam("id"));

router.use(requireAuth);

router.get(
  "/",
  validate(evaluationFilterSchema, "query"),
  controller.listEvaluations,
);
router.get("/:id", controller.getEvaluation);
router.post("/", validate(createEvaluationSchema), controller.createEvaluation);

export default router;
