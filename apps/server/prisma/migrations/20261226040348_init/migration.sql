-- CreateEnum
CREATE TYPE "HeroOrigin" AS ENUM ('STARTER', 'HELPER', 'GACHA');

-- CreateEnum
CREATE TYPE "BattleKind" AS ENUM ('TOWER', 'DUNGEON');

-- CreateEnum
CREATE TYPE "BattleMode" AS ENUM ('LIVE', 'DISPATCH');

-- CreateTable
CREATE TABLE "Account" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "accountId" UUID NOT NULL,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "ore" INTEGER NOT NULL DEFAULT 0,
    "highestFloor" INTEGER NOT NULL DEFAULT 0,
    "gachaUnlocked" BOOLEAN NOT NULL DEFAULT false,
    "infirmaryLevel" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "Hero" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "templateId" TEXT NOT NULL,
    "origin" "HeroOrigin" NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "stars" INTEGER NOT NULL,
    "squadSlot" INTEGER,
    "injuredUntil" TIMESTAMP(3),
    "busyUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Hero_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Battle" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "kind" "BattleKind" NOT NULL,
    "mode" "BattleMode" NOT NULL,
    "floor" INTEGER,
    "dungeonId" TEXT,
    "difficulty" TEXT,
    "seed" BIGINT NOT NULL,
    "engineVersion" TEXT NOT NULL,
    "dataVersion" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "ticks" INTEGER NOT NULL,
    "wavesCleared" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "log" JSONB NOT NULL,
    "reward" JSONB,
    "injuredHeroIds" TEXT[],
    "startedAt" TIMESTAMP(3) NOT NULL,
    "readyAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Battle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FloorClear" (
    "accountId" UUID NOT NULL,
    "floor" INTEGER NOT NULL,
    "battleId" UUID NOT NULL,
    "clearedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FloorClear_pkey" PRIMARY KEY ("accountId","floor")
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_email_key" ON "Account"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_accountId_idx" ON "Session"("accountId");

-- CreateIndex
CREATE INDEX "Hero_accountId_idx" ON "Hero"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "Hero_accountId_squadSlot_key" ON "Hero"("accountId", "squadSlot");

-- CreateIndex
CREATE INDEX "Battle_accountId_createdAt_idx" ON "Battle"("accountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Battle_accountId_idempotencyKey_key" ON "Battle"("accountId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "FloorClear_battleId_key" ON "FloorClear"("battleId");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hero" ADD CONSTRAINT "Hero_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Battle" ADD CONSTRAINT "Battle_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FloorClear" ADD CONSTRAINT "FloorClear_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
