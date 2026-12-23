import { Router } from "express";
import { validate, validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";
import {
  createJobSchema,
  requirementsSchema,
  updateJobSchema,
  jobListSchema,
} from "./schema";

const router = Router();
router.param("id", validateCuidParam("id"));

router.use(requireAuth);
router.get("/stats", controller.getStats);
router.get("/", validate(jobListSchema, "query"), controller.listJobs);
router.post("/", validate(createJobSchema), controller.createJob);
router.get("/:id", controller.getJob);
router.patch("/:id", validate(updateJobSchema), controller.updateJob);
router.delete("/:id", controller.deleteJob);
router.patch(
  "/:id/requirements",
  validate(requirementsSchema),
  controller.updateRequirements,
);
export default router;
