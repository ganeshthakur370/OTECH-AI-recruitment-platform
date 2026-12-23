import pino from "pino";
import { config } from "../config";

export const logger = pino({
  level: config.logLevel,
  transport:
    config.env !== "production"
      ? { target: "pino-pretty", options: { colorize: true, singleLine: true } }
      : undefined,
  redact: {
    paths: [
      "password",
      "*.password",
      "passwordHash",
      "*.passwordHash",
      "req.headers.authorization",
      "req.headers.cookie",
      "set-cookie",
      "*.authorization",
      "*.token",
      "*.accessToken",
      "*.refreshToken",
      "*.confirmationToken",
      "*.textContent",
      "*.parsedData",
      "*.resumeText",
      "*.buffer",
    ],
    censor: "[REDACTED]",
  },
});
