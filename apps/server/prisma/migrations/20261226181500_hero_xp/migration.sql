-- Experience towards the next level (hero XP v0.1). Existing heroes keep their level and start its bar at zero.
ALTER TABLE "Hero" ADD COLUMN "xp" INTEGER NOT NULL DEFAULT 0;
