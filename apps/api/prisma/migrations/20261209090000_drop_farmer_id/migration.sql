-- The Farmer ID is no longer a concept: farmers log in with Aadhaar, and files are referenced by
-- application number. Prior benefits are keyed by the farmer's user id instead.
ALTER TABLE "PriorBenefit" ADD COLUMN "farmerUserId" TEXT;
UPDATE "PriorBenefit" pb SET "farmerUserId" = fp."userId" FROM "FarmerProfile" fp WHERE fp."farmerId" = pb."farmerId";
DELETE FROM "PriorBenefit" WHERE "farmerUserId" IS NULL;
ALTER TABLE "PriorBenefit" ALTER COLUMN "farmerUserId" SET NOT NULL;
DROP INDEX "PriorBenefit_farmerId_idx";
ALTER TABLE "PriorBenefit" DROP COLUMN "farmerId";
CREATE INDEX "PriorBenefit_farmerUserId_idx" ON "PriorBenefit"("farmerUserId");

DROP INDEX "FarmerProfile_farmerId_key";
ALTER TABLE "FarmerProfile" DROP COLUMN "farmerId";
