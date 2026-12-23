import {
  Router,
  Request,
  Response,
  NextFunction,
  RequestHandler,
} from "express";
import multer from "multer";
import os from "os";
import path from "path";
import { mkdir, unlink } from "fs/promises";
import { randomUUID } from "crypto";
import { requireAuth } from "../../middleware/auth";
import { validateCuidParam } from "../../middleware/validate";
import { ApiError } from "../../lib/errors";
import { config } from "../../config";
import * as controller from "./controller";
import { uploadBatchSchema } from "./schema";

const router = Router();
router.param("id", validateCuidParam("id"));

const incomingDirectory = path.join(os.tmpdir(), "otech-incoming");
const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    mkdir(incomingDirectory, { recursive: true })
      .then(() => callback(null, incomingDirectory))
      .catch((error) => callback(error, incomingDirectory));
  },
  filename: (_req, file, callback) =>
    callback(
      null,
      `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`,
    ),
});
const upload = multer({
  storage,
  limits: {
    fileSize: config.uploads.maxUploadFileMB * 1024 * 1024,
    files: config.uploads.maxBatchFiles,
    fieldSize: 1024,
  },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (![".pdf", ".docx", ".zip"].includes(extension))
      return callback(
        ApiError.badRequest("Only PDF, DOCX and ZIP uploads are accepted"),
      );
    callback(null, true);
  },
});

router.use(requireAuth);
router.get("/", controller.listResumes);
router.get("/batches", controller.listBatches);
router.get("/batches/:id", controller.getBatch);
router.post("/batches/:id/retry", controller.retryBatch);
const validateUpload = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  try {
    req.body = uploadBatchSchema.parse(req.body);
    next();
  } catch (error) {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    void Promise.all(
      files.map((file) => unlink(file.path).catch(() => undefined)),
    ).finally(() => next(error));
  }
};
const acceptUploads: RequestHandler = (req, res, next) => {
  upload.array("files", config.uploads.maxBatchFiles)(
    req,
    res,
    (error: unknown) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (error) {
        void Promise.all(
          files.map((file) => unlink(file.path).catch(() => undefined)),
        ).finally(() => next(error));
        return;
      }
      const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
      if (totalBytes > config.uploads.maxTotalUncompressedMB * 1024 * 1024) {
        void Promise.all(
          files.map((file) => unlink(file.path).catch(() => undefined)),
        ).finally(() =>
          next(
            ApiError.badRequest(
              "Total upload size exceeds the configured batch limit",
            ),
          ),
        );
        return;
      }
      validateUpload(req, res, next);
    },
  );
};
router.post("/upload-batch", acceptUploads, controller.uploadBatch);
router.get("/:id/file", controller.downloadResume);
router.delete("/:id", controller.deleteResume);
router.get("/:id", controller.getResume);

export default router;
