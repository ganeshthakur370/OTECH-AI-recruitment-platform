ALTER TABLE "BatchFile"
ADD COLUMN "workerId" TEXT;

CREATE INDEX "BatchFile_batchId_status_idx"
ON "BatchFile"("batchId", "status");
