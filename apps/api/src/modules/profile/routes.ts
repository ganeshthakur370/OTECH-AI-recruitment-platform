import { Router } from "express";
import multer from "multer";
import { validate, validateCuidParam } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import { ApiError } from "../../lib/errors";
import * as controller from "./controller";
import {
  updateProfileSchema,
  updatePrefsSchema,
  scoringWeightsSchema,
} from "./schema";

const router = Router();
router.param("jobId", validateCuidParam("jobId"));

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype))
      return callback(
        ApiError.badRequest("Only PNG, JPEG and WebP images are accepted"),
      );
    callback(null, true);
  },
});

router.use(requireAuth);
router.get("/me", controller.getProfile);
router.get("/export", controller.exportWorkspace);
router.get("/media/:kind/:filename", controller.getProfileMedia);
router.patch("/me", validate(updateProfileSchema), controller.updateProfile);
router.patch("/prefs", validate(updatePrefsSchema), controller.updatePrefs);
router.post(
  "/media/:kind",
  imageUpload.single("image"),
  controller.updateAvatar,
);
router.post(
  "/scoring-weights",
  validate(scoringWeightsSchema),
  controller.updateScoringWeights,
);
router.post(
  "/jobs/:jobId/scoring-weights",
  validate(scoringWeightsSchema),
  controller.updateJobScoringWeights,
);

export default router;
