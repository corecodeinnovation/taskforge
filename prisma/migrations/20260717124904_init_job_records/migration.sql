-- CreateTable
CREATE TABLE "JobRecord" (
    "id" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "priority" INTEGER,
    "payload" JSONB NOT NULL,
    "result" JSONB,
    "failedReason" TEXT,
    "attemptsMade" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "JobRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JobRecord_state_idx" ON "JobRecord"("state");

-- CreateIndex
CREATE INDEX "JobRecord_name_idx" ON "JobRecord"("name");

-- CreateIndex
CREATE INDEX "JobRecord_updatedAt_idx" ON "JobRecord"("updatedAt");
