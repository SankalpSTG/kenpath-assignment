-- CreateEnum
CREATE TYPE "Role" AS ENUM ('FARMER', 'OFFICER');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('WAITLISTED', 'PENDING_DOCUMENT_UPLOAD', 'DOCUMENT_SCRUTINY', 'DOCUMENTS_SENT_BACK', 'PENDING_INVOICE_UPLOAD', 'SPOT_INSPECTION', 'INVOICE_SENT_BACK', 'PAYMENT_RECOMMENDATION', 'FUND_DISBURSED', 'REJECTED', 'SLA_CANCELLED', 'PRESANCTION_LAPSED', 'CANCELLED_BY_APPLICANT');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('QUOTATION', 'TEST_REPORT', 'TRACTOR_RC', 'INVOICE', 'INSPECTION_PHOTO');

-- CreateEnum
CREATE TYPE "AiKind" AS ENUM ('DOC_SCRUTINY', 'INSPECTION', 'PAYMENT');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('GENERAL', 'OBC', 'SC', 'ST', 'VJNT', 'SBC', 'EWS');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmerProfile" (
    "userId" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "isSmallMarginal" BOOLEAN NOT NULL,
    "ownsTractor" BOOLEAN NOT NULL,
    "village" TEXT NOT NULL,
    "taluka" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "bankMasked" TEXT NOT NULL,
    "landParcels" JSONB NOT NULL,

    CONSTRAINT "FarmerProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "OfficerProfile" (
    "userId" TEXT NOT NULL,
    "loginId" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designationMr" TEXT NOT NULL,
    "designationEn" TEXT NOT NULL,
    "circleMr" TEXT NOT NULL,
    "circleEn" TEXT NOT NULL,
    "villages" TEXT[],

    CONSTRAINT "OfficerProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Component" (
    "id" TEXT NOT NULL,
    "mainMr" TEXT NOT NULL,
    "mainEn" TEXT NOT NULL,
    "itemMr" TEXT NOT NULL,
    "itemEn" TEXT NOT NULL,
    "wheelDrive" TEXT,
    "hpRange" TEXT,
    "typeMr" TEXT NOT NULL,
    "typeEn" TEXT NOT NULL,
    "nameMr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "tractorDrawn" BOOLEAN NOT NULL,
    "ceilingPriority" INTEGER NOT NULL,
    "ceilingGeneral" INTEGER NOT NULL,
    "testedModels" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Component_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriorBenefit" (
    "id" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,

    CONSTRAINT "PriorBenefit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TalukaTarget" (
    "taluka" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "target" INTEGER NOT NULL,
    "used" INTEGER NOT NULL,

    CONSTRAINT "TalukaTarget_pkey" PRIMARY KEY ("taluka","year")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "appNo" TEXT NOT NULL,
    "farmerUserId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "status" "Status" NOT NULL,
    "taluka" TEXT NOT NULL,
    "stageEnteredAt" TIMESTAMP(3) NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL,
    "selectedAt" TIMESTAMP(3),
    "waitlistedAt" TIMESTAMP(3),
    "docsDueAt" TIMESTAMP(3),
    "presanctionNo" TEXT,
    "presanctionAt" TIMESTAMP(3),
    "presanctionValidUntil" TIMESTAMP(3),
    "indicativeSubsidy" INTEGER,
    "billAmountInclGst" INTEGER,
    "finalSubsidy" INTEGER,
    "sendBackCount" INTEGER NOT NULL DEFAULT 0,
    "lastResubmittedAt" TIMESTAMP(3),
    "holdsSlot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "version" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploadedAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "accuracyM" DOUBLE PRECISION,
    "capturedAt" TIMESTAMP(3),

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inspection" (
    "applicationId" TEXT NOT NULL,
    "officerUserId" TEXT NOT NULL,
    "visitedAt" TIMESTAMP(3),
    "checklist" JSONB NOT NULL,
    "serialNumber" TEXT,
    "notesMr" TEXT,
    "reportMr" TEXT,
    "confirmedBillAmount" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("applicationId")
);

-- CreateTable
CREATE TABLE "AiSuggestion" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" "AiKind" NOT NULL,
    "part" TEXT,
    "inputHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "input" JSONB,
    "output" JSONB,
    "errorKey" TEXT,
    "latencyMs" INTEGER,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "disposition" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorUserId" TEXT,
    "actorRole" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fromStatus" "Status",
    "toStatus" "Status",
    "reasonMr" TEXT,
    "data" JSONB,
    "aiSuggestionId" TEXT,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sequence" (
    "name" TEXT NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "Sequence_pkey" PRIMARY KEY ("name")
);

-- CreateIndex
CREATE UNIQUE INDEX "FarmerProfile_farmerId_key" ON "FarmerProfile"("farmerId");

-- CreateIndex
CREATE UNIQUE INDEX "FarmerProfile_mobile_key" ON "FarmerProfile"("mobile");

-- CreateIndex
CREATE INDEX "FarmerProfile_village_idx" ON "FarmerProfile"("village");

-- CreateIndex
CREATE UNIQUE INDEX "OfficerProfile_loginId_key" ON "OfficerProfile"("loginId");

-- CreateIndex
CREATE INDEX "PriorBenefit_farmerId_idx" ON "PriorBenefit"("farmerId");

-- CreateIndex
CREATE UNIQUE INDEX "Application_appNo_key" ON "Application"("appNo");

-- CreateIndex
CREATE UNIQUE INDEX "Application_presanctionNo_key" ON "Application"("presanctionNo");

-- CreateIndex
CREATE INDEX "Application_status_idx" ON "Application"("status");

-- CreateIndex
CREATE INDEX "Application_farmerUserId_idx" ON "Application"("farmerUserId");

-- CreateIndex
CREATE INDEX "Document_applicationId_kind_idx" ON "Document"("applicationId", "kind");

-- CreateIndex
CREATE INDEX "AiSuggestion_applicationId_kind_idx" ON "AiSuggestion"("applicationId", "kind");

-- CreateIndex
CREATE INDEX "Event_applicationId_at_idx" ON "Event"("applicationId", "at");

-- AddForeignKey
ALTER TABLE "FarmerProfile" ADD CONSTRAINT "FarmerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficerProfile" ADD CONSTRAINT "OfficerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
