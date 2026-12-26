-- Protocols gain versions, a draft that can be edited, the record of its
-- changes and the lease of the person who is editing it.
--
-- One transaction, so a failure leaves nothing half-applied and the migration
-- can run again. Existing rows are not changed: a NULL "lineageId" reads as
-- version 1 of its own lineage, as does a row that an older server inserts
-- during a rolling deployment.
BEGIN;

-- DropIndex
DROP INDEX "Protocol_hash_key";

-- AlterTable
ALTER TABLE "Protocol" ADD COLUMN     "assetManifest" JSONB,
ADD COLUMN     "lineageId" TEXT,
ADD COLUMN     "liveSince" TIMESTAMP(3),
ADD COLUMN     "ownName" TEXT,
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "publishedById" TEXT,
ADD COLUMN     "versionNote" TEXT,
ADD COLUMN     "versionNumber" INTEGER;

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "sha256" TEXT;

-- CreateTable
CREATE TABLE "ProtocolDraft" (
    "lineageId" TEXT NOT NULL,
    "sections" JSONB,
    "name" TEXT,
    "sequence" BIGINT NOT NULL DEFAULT 0,
    "cleanSequence" BIGINT NOT NULL DEFAULT 0,
    "baseVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProtocolDraft_pkey" PRIMARY KEY ("lineageId")
);

-- CreateTable
CREATE TABLE "ProtocolDraftEvent" (
    "lineageId" TEXT NOT NULL,
    "sequence" BIGINT NOT NULL,
    "operation" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProtocolDraftEvent_pkey" PRIMARY KEY ("lineageId","sequence")
);

-- CreateTable
CREATE TABLE "ProtocolEditLease" (
    "lineageId" TEXT NOT NULL,
    "fence" BIGINT NOT NULL DEFAULT 1,
    "userId" TEXT,
    "username" TEXT NOT NULL,
    "tabId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastActivityAt" TIMESTAMP(3) NOT NULL,
    "openSectionId" TEXT,
    "undoFrom" BIGINT NOT NULL DEFAULT 0,
    "requestedById" TEXT,
    "requestedByName" TEXT,
    "requestedTabId" TEXT,
    "requestedAt" TIMESTAMP(3),
    "requestDeclinedAt" TIMESTAMP(3),

    CONSTRAINT "ProtocolEditLease_pkey" PRIMARY KEY ("lineageId")
);

-- CreateTable
CREATE TABLE "UnreferencedFile" (
    "key" TEXT NOT NULL,
    "deleteAfter" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),

    CONSTRAINT "UnreferencedFile_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "_AssetToProtocolDraft" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AssetToProtocolDraft_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "ProtocolDraft_baseVersionId_idx" ON "ProtocolDraft"("baseVersionId");

-- CreateIndex
CREATE INDEX "ProtocolDraftEvent_createdAt_idx" ON "ProtocolDraftEvent"("createdAt");

-- CreateIndex
CREATE INDEX "ProtocolDraftEvent_authorId_idx" ON "ProtocolDraftEvent"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "ProtocolDraftEvent_lineageId_operation_requestId_key" ON "ProtocolDraftEvent"("lineageId", "operation", "requestId");

-- CreateIndex
CREATE INDEX "ProtocolEditLease_userId_idx" ON "ProtocolEditLease"("userId");

-- CreateIndex
CREATE INDEX "ProtocolEditLease_requestedById_idx" ON "ProtocolEditLease"("requestedById");

-- CreateIndex
CREATE INDEX "UnreferencedFile_deleteAfter_idx" ON "UnreferencedFile"("deleteAfter");

-- CreateIndex
CREATE INDEX "_AssetToProtocolDraft_B_index" ON "_AssetToProtocolDraft"("B");

-- CreateIndex
CREATE INDEX "Protocol_hash_idx" ON "Protocol"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "Protocol_lineageId_versionNumber_key" ON "Protocol"("lineageId", "versionNumber");

-- AddForeignKey
ALTER TABLE "Protocol" ADD CONSTRAINT "Protocol_lineageId_fkey" FOREIGN KEY ("lineageId") REFERENCES "Protocol"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Protocol" ADD CONSTRAINT "Protocol_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtocolDraft" ADD CONSTRAINT "ProtocolDraft_baseVersionId_fkey" FOREIGN KEY ("baseVersionId") REFERENCES "Protocol"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtocolDraftEvent" ADD CONSTRAINT "ProtocolDraftEvent_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtocolDraftEvent" ADD CONSTRAINT "ProtocolDraftEvent_lineageId_fkey" FOREIGN KEY ("lineageId") REFERENCES "ProtocolDraft"("lineageId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtocolEditLease" ADD CONSTRAINT "ProtocolEditLease_lineageId_fkey" FOREIGN KEY ("lineageId") REFERENCES "ProtocolDraft"("lineageId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtocolEditLease" ADD CONSTRAINT "ProtocolEditLease_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtocolEditLease" ADD CONSTRAINT "ProtocolEditLease_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AssetToProtocolDraft" ADD CONSTRAINT "_AssetToProtocolDraft_A_fkey" FOREIGN KEY ("A") REFERENCES "Asset"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AssetToProtocolDraft" ADD CONSTRAINT "_AssetToProtocolDraft_B_fkey" FOREIGN KEY ("B") REFERENCES "ProtocolDraft"("lineageId") ON DELETE CASCADE ON UPDATE CASCADE;


-- Prisma does not model this index. The exporter for schema 8 looks up each
-- protocol by its hash, so two schema 8 rows may never share one.
CREATE UNIQUE INDEX "Protocol_hash_legacy_key" ON "Protocol"("hash") WHERE "schemaVersion" <= 8;

COMMIT;
