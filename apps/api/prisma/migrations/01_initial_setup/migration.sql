CREATE TYPE "JobStatus" AS ENUM ('ACTIVE', 'DRAFT', 'PAUSED', 'CLOSED');
CREATE TYPE "CandidateStage" AS ENUM ('APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'FINAL_REVIEW', 'SELECTED', 'REJECTED');
CREATE TYPE "BatchStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TYPE "FileStatus" AS ENUM ('QUEUED', 'EXTRACTING', 'PARSING', 'SCORED', 'FAILED');
CREATE TYPE "InterviewType" AS ENUM ('TECHNICAL', 'HR', 'MANAGERIAL', 'PANEL', 'SCREENING');
CREATE TYPE "InterviewStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');
CREATE TYPE "NotificationType" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'ERROR', 'BATCH_PROGRESS', 'STAGE_CHANGE', 'INTERVIEW', 'AI');
CREATE TYPE "ConversationRole" AS ENUM ('USER', 'ASSISTANT');

CREATE TABLE "Recruiter" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "company" TEXT,
  "phone" TEXT,
  "jobTitle" TEXT,
  "department" TEXT,
  "location" TEXT,
  "intro" TEXT,
  "linkedin" TEXT,
  "avatarUrl" TEXT,
  "coverUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMP(3),
  "passwordChangedAt" TIMESTAMP(3),
  "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "isDemo" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "Recruiter_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Recruiter_email_key" ON "Recruiter"("email");

CREATE TABLE "RefreshToken" (
  "id" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RefreshToken_token_key" ON "RefreshToken"("token");

CREATE TABLE "RecruiterProfile" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "notificationPrefs" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RecruiterProfile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RecruiterProfile_recruiterId_key" ON "RecruiterProfile"("recruiterId");

CREATE TABLE "Job" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "department" TEXT,
  "location" TEXT,
  "employmentType" TEXT,
  "experienceMin" INTEGER,
  "experienceMax" INTEGER,
  "salaryMin" INTEGER,
  "salaryMax" INTEGER,
  "status" "JobStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Job_recruiterId_status_idx" ON "Job"("recruiterId", "status");

CREATE TABLE "JobRequirements" (
  "id" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "requiredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "preferredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "minExperience" INTEGER,
  "maxExperience" INTEGER,
  "education" TEXT,
  "responsibilities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "certifications" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JobRequirements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "JobRequirements_jobId_key" ON "JobRequirements"("jobId");

CREATE TABLE "Candidate" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "fullName" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "location" TEXT,
  "headline" TEXT,
  "summary" TEXT,
  "currentCompany" TEXT,
  "currentTitle" TEXT,
  "totalExperienceYears" DOUBLE PRECISION,
  "stage" "CandidateStage" NOT NULL DEFAULT 'APPLIED',
  "score" INTEGER,
  "jobId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Candidate_recruiterId_stage_idx" ON "Candidate"("recruiterId", "stage");
CREATE INDEX "Candidate_jobId_idx" ON "Candidate"("jobId");
CREATE UNIQUE INDEX "Candidate_recruiterId_email_key" ON "Candidate"("recruiterId", "email");

CREATE TABLE "CandidateSkill" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "level" INTEGER,
  "years" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CandidateSkill_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CandidateSkill_candidateId_idx" ON "CandidateSkill"("candidateId");

CREATE TABLE "CandidateStageHistory" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "fromStage" "CandidateStage",
  "toStage" "CandidateStage" NOT NULL,
  "note" TEXT,
  "changedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CandidateStageHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ResumeBatch" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "jobId" TEXT,
  "status" "BatchStatus" NOT NULL DEFAULT 'QUEUED',
  "totalFiles" INTEGER NOT NULL DEFAULT 0,
  "processedFiles" INTEGER NOT NULL DEFAULT 0,
  "failedFiles" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "workerId" TEXT,
  "lockedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResumeBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Resume" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "candidateId" TEXT,
  "batchId" TEXT,
  "fileName" TEXT NOT NULL,
  "storedName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "contentHash" TEXT,
  "textContent" TEXT,
  "parsedData" JSONB,
  "status" "FileStatus" NOT NULL DEFAULT 'QUEUED',
  "error" TEXT,
  "score" INTEGER,
  "extractedSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Resume_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Resume_recruiterId_contentHash_key" ON "Resume"("recruiterId", "contentHash");
CREATE INDEX "Resume_recruiterId_idx" ON "Resume"("recruiterId");
CREATE INDEX "Resume_candidateId_idx" ON "Resume"("candidateId");

CREATE TABLE "BatchFile" (
  "id" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "status" "FileStatus" NOT NULL DEFAULT 'QUEUED',
  "error" TEXT,
  "processedAt" TIMESTAMP(3),
  "resumeId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BatchFile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Evaluation" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "resumeId" TEXT,
  "score" INTEGER NOT NULL,
  "requiredSkillsScore" DOUBLE PRECISION,
  "experienceScore" DOUBLE PRECISION,
  "projectScore" DOUBLE PRECISION,
  "preferredSkillsScore" DOUBLE PRECISION,
  "educationScore" DOUBLE PRECISION,
  "matchedRequirements" TEXT[] NOT NULL,
  "undocumentedRequirements" TEXT[] NOT NULL,
  "verifyInInterview" TEXT[] NOT NULL,
  "rawEvidence" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Evaluation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Evaluation_jobId_score_idx" ON "Evaluation"("jobId", "score");
CREATE INDEX "Evaluation_candidateId_idx" ON "Evaluation"("candidateId");

CREATE TABLE "EvaluationEvidence" (
  "id" TEXT NOT NULL,
  "evaluationId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "claim" TEXT NOT NULL,
  "excerpt" TEXT,
  "verified" BOOLEAN,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EvaluationEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RecruiterNote" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "candidateId" TEXT,
  "evaluationId" TEXT,
  "content" TEXT NOT NULL,
  "isPrivate" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RecruiterNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Interview" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "jobId" TEXT,
  "type" "InterviewType" NOT NULL DEFAULT 'TECHNICAL',
  "status" "InterviewStatus" NOT NULL DEFAULT 'SCHEDULED',
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "durationMin" INTEGER NOT NULL DEFAULT 60,
  "interviewer" TEXT,
  "location" TEXT,
  "notes" TEXT,
  "scorecard" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Interview_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterviewQuestion" (
  "id" TEXT NOT NULL,
  "interviewId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "hint" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InterviewQuestion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "JobPosting" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "qualityScore" INTEGER,
  "issues" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JobPosting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notification" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "type" "NotificationType" NOT NULL DEFAULT 'INFO',
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "read" BOOLEAN NOT NULL DEFAULT false,
  "link" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Notification_recruiterId_read_idx" ON "Notification"("recruiterId", "read");

CREATE TABLE "Conversation" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "title" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConversationMessage" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "role" "ConversationRole" NOT NULL,
  "content" TEXT NOT NULL,
  "structuredData" JSONB,
  "toolCalls" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConversationMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ActivityLog" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "jobId" TEXT,
  "candidateId" TEXT,
  "action" TEXT NOT NULL,
  "entity" TEXT,
  "entityId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ActivityLog_recruiterId_createdAt_idx" ON "ActivityLog"("recruiterId", "createdAt");

CREATE TABLE "ScoringProfile" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "jobId" TEXT,
  "requiredSkillsWeight" INTEGER NOT NULL DEFAULT 40,
  "experienceWeight" INTEGER NOT NULL DEFAULT 25,
  "projectWeight" INTEGER NOT NULL DEFAULT 20,
  "preferredSkillsWeight" INTEGER NOT NULL DEFAULT 10,
  "educationWeight" INTEGER NOT NULL DEFAULT 5,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ScoringProfile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ScoringProfile_recruiterId_jobId_key" ON "ScoringProfile"("recruiterId", "jobId");
CREATE INDEX "ScoringProfile_recruiterId_idx" ON "ScoringProfile"("recruiterId");

CREATE TABLE "PendingAction" (
  "id" TEXT NOT NULL,
  "recruiterId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PendingAction_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PendingAction_tokenHash_key" ON "PendingAction"("tokenHash");
CREATE INDEX "PendingAction_recruiterId_expiresAt_idx" ON "PendingAction"("recruiterId", "expiresAt");

ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecruiterProfile" ADD CONSTRAINT "RecruiterProfile_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Job" ADD CONSTRAINT "Job_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobRequirements" ADD CONSTRAINT "JobRequirements_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CandidateSkill" ADD CONSTRAINT "CandidateSkill_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CandidateStageHistory" ADD CONSTRAINT "CandidateStageHistory_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResumeBatch" ADD CONSTRAINT "ResumeBatch_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResumeBatch" ADD CONSTRAINT "ResumeBatch_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ResumeBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BatchFile" ADD CONSTRAINT "BatchFile_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ResumeBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BatchFile" ADD CONSTRAINT "BatchFile_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EvaluationEvidence" ADD CONSTRAINT "EvaluationEvidence_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecruiterNote" ADD CONSTRAINT "RecruiterNote_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecruiterNote" ADD CONSTRAINT "RecruiterNote_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RecruiterNote" ADD CONSTRAINT "RecruiterNote_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InterviewQuestion" ADD CONSTRAINT "InterviewQuestion_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversationMessage" ADD CONSTRAINT "ConversationMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ScoringProfile" ADD CONSTRAINT "ScoringProfile_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ScoringProfile" ADD CONSTRAINT "ScoringProfile_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PendingAction" ADD CONSTRAINT "PendingAction_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Recruiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "ResumeBatch_status_lockedAt_idx" ON "ResumeBatch"("status", "lockedAt");
