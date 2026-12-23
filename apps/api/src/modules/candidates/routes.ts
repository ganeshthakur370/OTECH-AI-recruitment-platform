import { Router } from "express";
import { validate, validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";
import {
  candidateFilterSchema,
  createCandidateSchema,
  updateStageSchema,
  candidateNoteSchema,
} from "./schema";

const router = Router();
router.param("id", validateCuidParam("id"));

router.use(requireAuth);
router.get("/compare", controller.compareCandidates);
router.get(
  "/",
  validate(candidateFilterSchema, "query"),
  controller.listCandidates,
);
router.post("/", validate(createCandidateSchema), controller.createCandidate);
router.post("/bulk-stage", controller.bulkUpdateStage);
router.get("/:id", controller.getCandidate);
router.patch("/:id/saved", controller.setCandidateSaved);
router.delete("/:id", controller.deleteCandidate);
router.get("/:id/matches", controller.getOtherJobMatches);
router.patch("/:id/stage", validate(updateStageSchema), controller.updateStage);
router.post(
  "/:id/notes",
  validate(candidateNoteSchema),
  controller.addCandidateNote,
);
export default router;
