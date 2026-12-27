-- The files and API keys that an editor has chosen in a dialog that is still
-- open. One transaction, so a failure leaves nothing half-applied.
BEGIN;

-- CreateTable
CREATE TABLE "StagedResource" (
    "id" TEXT NOT NULL,
    "lineageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tabId" TEXT NOT NULL,
    "editId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "key" TEXT,
    "url" TEXT,
    "source" TEXT,
    "contentType" TEXT,
    "size" INTEGER,
    "sha256" TEXT,
    "value" TEXT,

    CONSTRAINT "StagedResource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StagedResource_key_key" ON "StagedResource"("key");

-- CreateIndex
CREATE INDEX "StagedResource_userId_idx" ON "StagedResource"("userId");

-- CreateIndex
CREATE INDEX "StagedResource_createdAt_idx" ON "StagedResource"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StagedResource_lineageId_userId_tabId_editId_type_requestId_key" ON "StagedResource"("lineageId", "userId", "tabId", "editId", "type", "requestId");

-- AddForeignKey
ALTER TABLE "StagedResource" ADD CONSTRAINT "StagedResource_lineageId_fkey" FOREIGN KEY ("lineageId") REFERENCES "ProtocolDraft"("lineageId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StagedResource" ADD CONSTRAINT "StagedResource_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


COMMIT;
