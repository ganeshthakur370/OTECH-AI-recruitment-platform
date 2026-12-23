import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  changePasswordSchema,
} from "./schema";
import { validate } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./controller";
import { asyncHandler } from "../../lib/errors";
import { config } from "../../config";
import { changePassword } from "./service";

const router = Router();

const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Too many auth attempts, try later",
    },
  },
});

router.post(
  "/register",
  authLimiter,
  validate(registerSchema),
  asyncHandler(controller.register),
);
router.post(
  "/login",
  authLimiter,
  validate(loginSchema),
  asyncHandler(controller.login),
);
router.post(
  "/refresh",
  authLimiter,
  validate(refreshSchema),
  asyncHandler(controller.refresh),
);
router.post(
  "/logout",
  authLimiter,
  validate(logoutSchema),
  asyncHandler(controller.logout),
);
router.get("/me", requireAuth, asyncHandler(controller.me));
router.post(
  "/change-password",
  requireAuth,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const result = await changePassword(
      req.user!.id,
      currentPassword,
      newPassword,
    );
    res.json(result);
  }),
);

export default router;
