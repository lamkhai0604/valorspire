-- Review SRV-02 and SRV-03: persist the full log header and pin the reward at battle start.
-- Rows written before this migration get a header rebuilt from their own columns and a zero reward.
ALTER TABLE "Battle" ADD COLUMN "header" JSONB;
ALTER TABLE "Battle" ADD COLUMN "pendingReward" JSONB;
UPDATE "Battle" SET
  "header" = jsonb_build_object('engineVersion', "engineVersion", 'dataVersion', "dataVersion", 'seed', "seed", 'legacy', true),
  "pendingReward" = '{"gold": 0, "ore": 0}'::jsonb;
ALTER TABLE "Battle" ALTER COLUMN "header" SET NOT NULL;
ALTER TABLE "Battle" ALTER COLUMN "pendingReward" SET NOT NULL;
