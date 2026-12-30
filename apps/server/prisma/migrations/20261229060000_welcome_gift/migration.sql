-- Summon rules 3: the welcome gift is stored apart from the calls.
ALTER TABLE "Summon" ADD COLUMN "welcomeGift" JSONB;
