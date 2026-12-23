import { z } from "zod";

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(30).optional().nullable(),
  jobTitle: z.string().max(120).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  department: z.string().max(120).optional().nullable(),
  location: z.string().max(120).optional().nullable(),
  intro: z.string().max(2000).optional().nullable(),
  linkedin: z.string().max(300).optional().nullable(),
});

const notificationPrefsSchema = z
  .object({
    general: z.boolean().optional(),
    interviews: z.boolean().optional(),
    resumeBatches: z.boolean().optional(),
    candidateStages: z.boolean().optional(),
  })
  .strict();

export const updatePrefsSchema = z
  .object({
    notificationsEnabled: z.boolean().optional(),
    notificationPrefs: notificationPrefsSchema.optional(),
  })
  .strict();

export const updateAvatarSchema = z.object({
  avatarUrl: z.string().max(500).optional().nullable(),
  coverUrl: z.string().max(500).optional().nullable(),
});

export const scoringWeightsSchema = z
  .object({
    requiredSkillsWeight: z.number().int().min(0).max(100),
    experienceWeight: z.number().int().min(0).max(100),
    projectWeight: z.number().int().min(0).max(100),
    preferredSkillsWeight: z.number().int().min(0).max(100),
    educationWeight: z.number().int().min(0).max(100),
  })
  .refine(
    (weights) =>
      weights.requiredSkillsWeight +
        weights.experienceWeight +
        weights.projectWeight +
        weights.preferredSkillsWeight +
        weights.educationWeight ===
      100,
    { message: "Scoring weights must total 100" },
  );
