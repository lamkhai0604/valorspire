-- Hero Souls, and first-clear rewards for floors cleared before they existed.
ALTER TABLE "Hero" ADD COLUMN "souls" INTEGER NOT NULL DEFAULT 0;

UPDATE "Hero" h SET "souls" = (
  SELECT count(*) FROM "FloorClear" f
  WHERE f."accountId" = h."accountId"
    AND ((f."floor" = 1 AND h."templateId" = 'H01') OR (f."floor" = 2 AND h."templateId" = 'H02')
      OR (f."floor" = 3 AND h."templateId" = 'H03') OR (f."floor" = 4 AND h."templateId" = 'H04') OR f."floor" = 5)
)
WHERE h."templateId" IN ('H01', 'H02', 'H03', 'H04');

-- Rhea joins everyone who has already cleared floor 5.
INSERT INTO "Hero" ("id", "accountId", "templateId", "origin", "level")
SELECT gen_random_uuid(), "accountId", 'H05', 'HELPER', 4 FROM "FloorClear" WHERE "floor" = 5
ON CONFLICT ("accountId", "templateId") DO NOTHING;
