import { z } from "zod";

const employmentType = z.enum([
  "FULL_TIME",
  "PART_TIME",
  "CONTRACT",
  "REMOTE",
  "INTERNSHIP",
]);
const jobStatus = z.enum(["ACTIVE", "DRAFT", "PAUSED", "CLOSED"]);

export const requirementsSchema = z.object({
  requiredSkills: z
    .array(z.string().trim().min(1).max(100))
    .max(100)
    .optional(),
  preferredSkills: z
    .array(z.string().trim().min(1).max(100))
    .max(100)
    .optional(),
  minExperience: z.number().int().min(0).max(60).optional().nullable(),
  maxExperience: z.number().int().min(0).max(60).optional().nullable(),
  education: z.string().max(500).optional().nullable(),
  responsibilities: z.array(z.string().max(1000)).max(100).optional(),
  certifications: z.array(z.string().max(200)).max(100).optional(),
});

export const createJobSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().min(10).max(10000),
    department: z.string().max(100).optional().nullable(),
    location: z.string().max(100).optional().nullable(),
    employmentType: employmentType.optional(),
    experienceMin: z.number().int().min(0).max(60).optional().nullable(),
    experienceMax: z.number().int().min(0).max(60).optional().nullable(),
    salaryMin: z.number().int().min(0).optional().nullable(),
    salaryMax: z.number().int().min(0).optional().nullable(),
    requirements: requirementsSchema.optional(),
    status: jobStatus.default("DRAFT"),
  })
  .strict()
  .refine(
    (value) =>
      value.experienceMin == null ||
      value.experienceMax == null ||
      value.experienceMax >= value.experienceMin,
    {
      message:
        "Maximum experience must be greater than or equal to minimum experience",
      path: ["experienceMax"],
    },
  )
  .refine(
    (value) =>
      value.salaryMin == null ||
      value.salaryMax == null ||
      value.salaryMax >= value.salaryMin,
    {
      message: "Maximum salary must be greater than or equal to minimum salary",
      path: ["salaryMax"],
    },
  );

export const updateJobSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().min(10).max(10000).optional(),
    department: z.string().max(100).optional().nullable(),
    location: z.string().max(100).optional().nullable(),
    status: jobStatus.optional(),
    employmentType: employmentType.optional().nullable(),
    experienceMin: z.number().int().min(0).max(60).optional().nullable(),
    experienceMax: z.number().int().min(0).max(60).optional().nullable(),
    salaryMin: z.number().int().min(0).optional().nullable(),
    salaryMax: z.number().int().min(0).optional().nullable(),
  })
  .strict();

export const jobListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: jobStatus.optional(),
  search: z.string().trim().max(200).optional(),
});

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
export type RequirementsInput = z.infer<typeof requirementsSchema>;
