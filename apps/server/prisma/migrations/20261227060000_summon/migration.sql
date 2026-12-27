ALTER TABLE "Player"
  ADD COLUMN "nameShards" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "summonPity" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "wishedHero" TEXT,
  ADD COLUMN "welcomeUsed" BOOLEAN NOT NULL DEFAULT false;

-- Floors cleared before Name Shards existed pay them now, once: 3 for floors 1-4, 8 for floor 5.
UPDATE "Player" p SET "nameShards" = c.shards
FROM (SELECT "accountId", SUM(CASE WHEN "floor" = 5 THEN 8 ELSE 3 END)::INTEGER AS shards FROM "FloorClear" GROUP BY "accountId") c
WHERE c."accountId" = p."accountId";

-- CreateTable
CREATE TABLE "Summon" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "cost" INTEGER NOT NULL,
    "seed" BIGINT NOT NULL,
    "rules" INTEGER NOT NULL,
    "dataVersion" TEXT NOT NULL,
    "wishedHero" TEXT,
    "pityBefore" INTEGER NOT NULL,
    "pityAfter" INTEGER NOT NULL,
    "results" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Summon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Summon_accountId_createdAt_idx" ON "Summon"("accountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Summon_accountId_idempotencyKey_key" ON "Summon"("accountId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "Summon" ADD CONSTRAINT "Summon_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
