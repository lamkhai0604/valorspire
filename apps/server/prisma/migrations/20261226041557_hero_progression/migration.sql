-- Hero progression fields from hero design sketch v0.1.
-- Existing heroes keep their current stars as their original stars.
ALTER TABLE "Hero" ADD COLUMN "originStars" INTEGER;
UPDATE "Hero" SET "originStars" = "stars";
ALTER TABLE "Hero" ALTER COLUMN "originStars" SET NOT NULL;

ALTER TABLE "Hero" ADD COLUMN "heroClass" TEXT,
ADD COLUMN "talentId" TEXT,
ADD COLUMN "cardStats" JSONB;
