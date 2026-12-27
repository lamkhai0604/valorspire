-- Everyone so far fought in 2-2, so existing squads keep their exact places.
ALTER TABLE "Player" ADD COLUMN "formation" TEXT NOT NULL DEFAULT '2-2';
