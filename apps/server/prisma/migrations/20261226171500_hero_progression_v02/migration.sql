-- Hero progression v0.2: rarity, class and talent are fixed per hero, so they live in game data.
-- Every hero starts at 1 star. No ascension existed before this, so stored stars were only starting values.
UPDATE "Hero" SET "stars" = 1;
ALTER TABLE "Hero" ALTER COLUMN "stars" SET DEFAULT 1;
ALTER TABLE "Hero" DROP COLUMN "originStars",
DROP COLUMN "heroClass",
DROP COLUMN "talentId",
DROP COLUMN "cardStats";

-- One playable copy of each hero per account. The new index also covers lookups by account.
DROP INDEX "Hero_accountId_idx";
CREATE UNIQUE INDEX "Hero_accountId_templateId_key" ON "Hero"("accountId", "templateId");
