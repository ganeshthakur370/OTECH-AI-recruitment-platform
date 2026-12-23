import dotenv from "dotenv";
import path from "node:path";
import { existsSync } from "node:fs";
import { z } from "zod";

const envCandidates = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "../../.env"),
  path.resolve(process.cwd(), "../.env"),
];
const envFile = envCandidates.find((candidate) => existsSync(candidate));
if (envFile) dotenv.config({ path: envFile });

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://otech:otech@localhost:5432/otech?schema=public"),
  JWT_ACCESS_SECRET: z.string().default("dev-access-secret-change-me"),
  JWT_REFRESH_SECRET: z.string().default("dev-refresh-secret-change-me"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(90),
  GEMINI_API_KEY: z.string().trim().default(""),
  GEMINI_MODEL: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().min(1).default("gemini-3.8-flash"),
  ),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().default(10),
  MAX_UPLOAD_FILE_MB: z.coerce.number().int().positive().max(500).default(100),
  MAX_BATCH_FILES: z.coerce.number().int().positive().max(500).default(500),
  MAX_TOTAL_UNCOMPRESSED_MB: z.coerce.number().int().positive().default(500),
  MAX_COMPRESSION_RATIO: z.coerce.number().positive().default(100),
  MAX_TEXT_LENGTH: z.coerce.number().int().positive().default(50000),
  UPLOAD_DIR: z.string().default("uploads"),
  LOG_LEVEL: z.string().default("info"),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
});

const parsed = environmentSchema.safeParse(process.env);
if (!parsed.success)
  throw new Error(
    `Invalid environment configuration: ${parsed.error.issues.map((issue) => issue.path.join(".") + " " + issue.message).join("; ")}`,
  );
const env = parsed.data;
if (
  env.NODE_ENV === "production" &&
  (env.JWT_ACCESS_SECRET.length < 32 ||
    env.JWT_REFRESH_SECRET.length < 32 ||
    env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET ||
    /change-me|replace-with|your-access|your-refresh|dev-access|dev-refresh/i.test(
      env.JWT_ACCESS_SECRET + " " + env.JWT_REFRESH_SECRET,
    ))
) {
  throw new Error(
    "Production requires two distinct JWT secrets of at least 32 non-placeholder characters",
  );
}
const secureCookies =
  env.COOKIE_SECURE === undefined
    ? env.NODE_ENV === "production"
    : env.COOKIE_SECURE === "true";
if (env.COOKIE_SAME_SITE === "none" && !secureCookies) {
  throw new Error(
    "COOKIE_SAME_SITE=none requires secure cookies; browsers reject insecure SameSite=None cookies",
  );
}

export const config = {
  env: env.NODE_ENV,
  cookies: {
    secure:
      env.COOKIE_SECURE === undefined
        ? env.NODE_ENV === "production"
        : env.COOKIE_SECURE === "true",
    sameSite: env.COOKIE_SAME_SITE,
  },
  port: env.PORT,
  databaseUrl: env.DATABASE_URL,
  jwt: {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresInDays: env.JWT_REFRESH_EXPIRES_DAYS,
  },
  corsOrigin: env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  gemini: { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL },
  uploads: {
    dir: env.UPLOAD_DIR,
    maxFileSizeMB: env.MAX_FILE_SIZE_MB,
    maxUploadFileMB: env.MAX_UPLOAD_FILE_MB,
    maxBatchFiles: env.MAX_BATCH_FILES,
    maxTotalUncompressedMB: env.MAX_TOTAL_UNCOMPRESSED_MB,
    maxCompressionRatio: env.MAX_COMPRESSION_RATIO,
    maxTextLength: env.MAX_TEXT_LENGTH,
  },
  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: env.RATE_LIMIT_MAX,
    authMax: env.AUTH_RATE_LIMIT_MAX,
  },
  logLevel: env.LOG_LEVEL,
};

export type AppConfig = typeof config;
