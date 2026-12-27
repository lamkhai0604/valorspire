-- Tower Auto Repeat v0.1.
ALTER TABLE "Hero" ADD COLUMN "autoBatchId" UUID;

CREATE TABLE "AutoBatch" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "plan" JSONB NOT NULL,
    "state" JSONB NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3),

    CONSTRAINT "AutoBatch_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AutoBatch_accountId_startedAt_idx" ON "AutoBatch"("accountId", "startedAt");
CREATE UNIQUE INDEX "AutoBatch_accountId_idempotencyKey_key" ON "AutoBatch"("accountId", "idempotencyKey");
-- At most one running batch per account, even if a code path forgets the player lock.
CREATE UNIQUE INDEX "AutoBatch_one_active_per_account" ON "AutoBatch"("accountId") WHERE "endedAt" IS NULL;

ALTER TABLE "AutoBatch" ADD CONSTRAINT "AutoBatch_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
