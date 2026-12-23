import { z } from "zod";
export const generatePostingSchema = z
  .object({
    jobId: z.string().cuid(),
    platform: z.enum([
      "linkedin",
      "naukri",
      "indeed",
      "wellfound",
      "internshala",
    ]),
    content: z.string().trim().min(50).max(15000).optional(),
  })
  .strict();
export type GeneratePostingInput = z.infer<typeof generatePostingSchema>;

export const getPlatformsQuerySchema = z
  .object({ jobId: z.string().cuid().optional() })
  .strict();
