import path from "node:path";

process.env.NODE_ENV = "test";
if (process.env.TEST_DATABASE_URL)
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET ||=
  "otech-vitest-access-secret-not-for-production";
process.env.JWT_REFRESH_SECRET ||=
  "otech-vitest-refresh-secret-not-for-production";
process.env.GEMINI_API_KEY = "";
process.env.UPLOAD_DIR ||= path.resolve(process.cwd(), ".test-uploads");
