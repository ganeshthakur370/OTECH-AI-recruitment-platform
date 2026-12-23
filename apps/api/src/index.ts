import express from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import compression from "compression";
import { config } from "./config";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { initializeSockets } from "./sockets";
import { startResumeWorker, stopResumeWorker } from "./modules/resumes/service";
import authRoutes from "./modules/auth/routes";
import profileRoutes from "./modules/profile/routes";
import jobsRoutes from "./modules/jobs/routes";
import candidatesRoutes from "./modules/candidates/routes";
import resumesRoutes from "./modules/resumes/routes";
import evaluationsRoutes from "./modules/evaluation/routes";
import interviewsRoutes from "./modules/interviews/routes";
import aiRoutes from "./modules/ai-agent/routes";
import analyticsRoutes from "./modules/analytics/routes";
import notificationsRoutes from "./modules/notifications/routes";
import postingsRoutes from "./modules/postings/routes";

const app = express();
const server = http.createServer(app);
initializeSockets(server);
app.disable("x-powered-by");
app.set("trust proxy", config.env === "production" ? 1 : false);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        connectSrc: ["'self'", "ws:", "wss:"],
        imgSrc: ["'self'", "data:", "blob:"],
        frameSrc: ["'self'", "blob:"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  }),
);
app.use(compression());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || config.corsOrigin.includes(origin))
        return callback(null, true);
      return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

const generalLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/ai/chat",
});
app.use("/api/v1", generalLimiter);

app.get("/healthz", (_req, res) => res.json({ status: "ok" }));
app.get("/readyz", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", database: "connected" });
  } catch {
    res.status(503).json({ status: "not_ready", database: "disconnected" });
  }
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/jobs", jobsRoutes);
app.use("/api/v1/candidates", candidatesRoutes);
app.use("/api/v1/resumes", resumesRoutes);
app.use("/api/v1/evaluations", evaluationsRoutes);
app.use("/api/v1/interviews", interviewsRoutes);
app.use("/api/v1/ai", aiRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/notifications", notificationsRoutes);
app.use("/api/v1/postings", postingsRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

if (config.env !== "test") {
  server.listen(config.port, () => {
    logger.info({ port: config.port }, "OTech API server started");
    startResumeWorker();
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down OTech API");
  stopResumeWorker();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

export { app, server };
