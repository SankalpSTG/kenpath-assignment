-- Farmers log in with Aadhaar: keyed hash for lookup + last 4 digits for display.
-- Existing rows get a placeholder that can never match a real hash (re-seed or re-register them).
ALTER TABLE "FarmerProfile" ADD COLUMN "aadhaarHash" TEXT, ADD COLUMN "aadhaarLast4" TEXT;
UPDATE "FarmerProfile" SET "aadhaarHash" = 'unset-' || "farmerId", "aadhaarLast4" = '0000';
ALTER TABLE "FarmerProfile" ALTER COLUMN "aadhaarHash" SET NOT NULL, ALTER COLUMN "aadhaarLast4" SET NOT NULL;
CREATE UNIQUE INDEX "FarmerProfile_aadhaarHash_key" ON "FarmerProfile"("aadhaarHash");
