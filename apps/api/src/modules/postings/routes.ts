import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { generatePostingSchema } from "./schema";
import * as controller from "./controller";
const router = Router();
router.use(requireAuth);
router.get("/", controller.listPostings);
router.get("/platforms", controller.getPlatforms);
router.post(
  "/generate",
  validate(generatePostingSchema),
  controller.generatePosting,
);
export default router;
