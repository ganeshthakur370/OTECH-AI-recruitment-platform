import { z } from "zod";

export const toolNameSchema = z.enum([
  "create_job",
  "update_job",
  "delete_job",
  "list_interviews",
  "schedule_interview",
  "schedule_interviews",
  "update_interview",
  "delete_interview",
  "analyze_job",
  "generate_jd",
  "process_resumes",
  "save_candidate",
  "delete_candidate",
  "delete_resume",
  "rank_candidates",
  "search_candidates",
  "compare_candidates",
  "generate_interview",
  "update_candidate_stage",
  "generate_posting",
  "get_analytics",
  "recommend_posting_platforms",
  "prepare_platform_posting",
]);

export const toolCallSchema = z
  .object({
    tool: toolNameSchema,
    args: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();
export const conversationSchema = z
  .object({
    message: z.string().trim().min(1).max(10000),
    sessionId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();
export const confirmationSchema = z
  .object({ token: z.string().min(20).max(4096) })
  .strict();
export type ToolCallInput = z.infer<typeof toolCallSchema>;
export type ConversationInput = z.infer<typeof conversationSchema>;
