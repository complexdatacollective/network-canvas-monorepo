# Fresco protocol editing: data layer and server

Written 24 December 2026 against `b22cdb9717` plus the design commit `8fbaf77124`. Paths are relative to `apps/fresco` unless they start with `packages/`, `apps/` or `scripts/`. "Ran" marks what was run and observed, "Read" marks what was only read, and "Design" marks a decision that no run covers.

Proof files: `<scratchpad>/ds-proof/` (`new/schema.prisma`, `new/migrations/20261224120000_add_protocol_versions_and_drafts/migration.sql`, `store.ts`, `proof.ts`, `oracle.mjs`, `size.ts`, `mig.ts`).

## 1. What was proved

**Ran**, Postgres 17 with the server time zone set to Africa/Johannesburg, Prisma 7.10.1. `proof.ts` was run twice: with `PrismaPg`, and with `PrismaNeon` whose WebSockets went through a small local WebSocket-to-TCP proxy. All 18 checks passed with both adapters.

| Question                                                                                                           | Result                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Migration on a database with rows (4 protocols, 18 interviews, assets, links, events)                              | Every old column of those rows was identical before and after (31 lines compared).                                          |
| Release-test oracles `protocolKeptProblems` and `interviewKeptProblems`, using the queries of `migration-lane.mjs` | No problems. `familyKeptProblems` and the Docker lanes were not run.                                                        |
| `prisma migrate diff --exit-code` afterwards, as `setup-database.ts` runs it                                       | Exit 0. The partial index in SQL is not reported as a difference, so no preview feature is needed.                          |
| Migration that fails in its last statement                                                                         | No column left behind. It runs again after `migrate resolve --rolled-back`.                                                 |
| Client generated from the old schema, after the migration                                                          | Inserts protocol, assets and interview. A duplicate schema 8 hash still gives P2002. A duplicate schema 9 hash is accepted. |
| Four imports of one new hash at once                                                                               | One row, three "already here".                                                                                              |
| 40 races of two editors for an expired lease                                                                       | One winner each time; the fence increased by one each time.                                                                 |
| Repeated request, including four at once                                                                           | Applied once; the same result every time.                                                                                   |
| 20 writes at once from two pools                                                                                   | None lost; no gap in the sequence.                                                                                          |
| Take-over during a write                                                                                           | It waits for the write, whose activity then refuses the take-over.                                                          |
| Write after the lease was lost                                                                                     | Refused; the sequence does not change. A repeat of an earlier write still gets its stored result.                           |
| Two publications at once, different requests                                                                       | One version; the other gets `changed`.                                                                                      |
| The same publication three times at once                                                                           | One version, three equal results.                                                                                           |
| Publication over a row from the old server                                                                         | The root becomes version 1, and its interview stays on it.                                                                  |
| Old client deletes version 1 of a lineage with later versions                                                      | Refused by the foreign key.                                                                                                 |
| Account deletion                                                                                                   | Event keeps the username; the lease is free.                                                                                |

Mutations: without the advisory lock the proof fails with P2002; without the lease check it fails at "write after the lease was lost".

Cost of one write (**ran**, local, `PrismaPg`, 60 writes): sections of 62 kB, median 24 ms, p95 171 ms; 622 kB, median 86 ms, p95 168 ms. One JSON column is sufficient.

Not run: a real Neon database, PgBouncer, PostgreSQL older than 17, the released old server itself (only its Prisma schema), object storage, any Next code.

### Transactions with the Neon adapter

- **Read**, `@prisma/adapter-neon` 7.10.1 `dist/index.mjs`: `PrismaNeon`, which `lib/db/index.ts` uses, takes one client from the pool, sends `BEGIN` and keeps the transaction on it. Only `PrismaNeonHttp`, which Fresco does not use, refuses transactions.
- **Read**, Neon documentation: WebSockets (`Pool`, `Client`) are the choice for interactive transactions.
- **Read**, Prisma 6 documentation and the installed 7.10.1 runtime: `maxWait` 2 s, `timeout` 5 s, isolation from the database (READ COMMITTED), and no network requests inside the callback. The unversioned documentation page now describes a different API (`db.transaction`, no `maxWait`); do not follow it.
- **Decision**: interactive `$transaction(async (tx) => …)` for both adapters, with `{ maxWait: 10_000, timeout: 20_000 }`. Use only transaction-level advisory locks and row locks. Session locks, `SET` and `LISTEN` are not safe on a pooled connection.
- Do not set REPEATABLE READ or higher: its snapshot is taken by the statement that waits for the lock, so the transaction would read old rows.
- Take the lock with `$executeRaw`. The function returns `void`, and only this form was run.
- The comment in `scripts/setup-database.ts` that the Neon adapter does not work in Node is out of date. The script can still use `PrismaPg`.

### Surprise: `timestamptz` is unsafe with these adapters

**Ran.** With a server time zone other than UTC, a `timestamptz` read through Prisma has its offset replaced by `+00:00`, and a value written by the client is stored wrong by the offset (7200 s here). Reads and writes by Prisma cancel out, so it is only visible beside SQL time. The first schema used `@db.Timestamptz(3)` and failed. Use plain `DateTime`, like the rest of the schema, and in SQL always `timezone('utc', clock_timestamp())`.

### Surprise: the stored columns are not enough to migrate schema 8

**Ran**, `release-smoke-schema8`: with the full document and the ids of all files as `supplied`, the migration succeeds without reading `marker.png` (4 stages become 5, valid). With only the columns of the `Protocol` row it fails with `MigrationResourceError`, because the row has no manifest. When there is no original file, the manifest must be rebuilt from the `Asset` rows, with the stored `name` as both `name` and `source`.

## 2. Schema

New and changed parts of `lib/db/schema.prisma`:

```prisma
// User gains:
  publishedVersions   Protocol[]
  draftEvents         ProtocolDraftEvent[]
  editLeases          ProtocolEditLease[]  @relation("EditLeaseHolder")
  editRequests        ProtocolEditLease[]  @relation("EditLeaseRequester")

// Protocol: "hash" loses @unique; the lines from lineageId are new.
model Protocol {
  id              String      @id @default(cuid())
  // The content hash. Two rows may share one: it leaves out the name,
  // description, resources and experiments. The migration also creates
  // "Protocol_hash_legacy_key", a unique index for schema 8 and earlier, whose
  // exporter looks protocols up by hash.
  hash            String
  name            String
  schemaVersion   Int
  description     String?
  importedAt      DateTime    @default(now())
  lastModified    DateTime
  stages          Json
  codebook        Json
  // The protocol's language declaration ({ defaultLocale, locales }). The
  // default is the declaration every protocol migrated from a schema without
  // languages carries, so rows stored before this column existed, and rows an
  // older server inserts during a rolling deploy, read as that.
  localization    Json        @default("{\"defaultLocale\":\"en\",\"locales\":[\"en\"]}")
  // The interview's shared wording (`interfaceText`): its buttons, passphrase,
  // form and answer-check messages, in the protocol's languages. NULL for a
  // protocol that holds none, which shows the interview's own wording.
  interfaceText   Json?
  assets          Asset[]
  interviews      Interview[]
  // The protocol's `experiments`. A schema 8 row's say whether the bundled
  // schema 8 interview encrypts its encrypted attributes.
  experiments     Json?
  originalFileKey String?
  originalFileUrl String?

  // One row is one published version, whose content never changes. The lineage
  // is the id of the first version. NULL (a row stored before versions existed,
  // or by an older server) reads as version 1 of its own lineage.
  lineageId     String?
  lineage       Protocol?       @relation("ProtocolLineage", fields: [lineageId], references: [id], onDelete: NoAction)
  versions      Protocol[]      @relation("ProtocolLineage")
  versionNumber Int?
  publishedAt   DateTime?
  publishedById String?
  publishedBy   User?           @relation(fields: [publishedById], references: [id], onDelete: SetNull)
  versionNote   String?
  // The version of a lineage with the latest liveSince is used for new
  // interviews. NULL reads as importedAt.
  liveSince     DateTime?
  // The name and the resources as the protocol states them. NULL when only the
  // original file has them. An API key's value is in Asset, never here.
  ownName       String?
  assetManifest Json?
  basedDrafts   ProtocolDraft[]

  @@unique([lineageId, versionNumber])
  @@index([hash])
}

model Asset {
  key       String          @id
  assetId   String          @unique
  name      String
  type      String
  url       String
  size      Int
  protocols Protocol[]
  drafts    ProtocolDraft[]
  value     String?
  // SHA-256 of the file, in hexadecimal. NULL until it has been computed.
  sha256    String?

  @@index(fields: [assetId, key])
}

model ProtocolDraft {
  // The id of the lineage's first version, chosen before that version exists.
  lineageId     String               @id
  // By section id: { document, sequence }. NULL when there is no draft. The row
  // stays, so that the sequence never repeats.
  sections      Json?
  name          String?
  sequence      BigInt               @default(0)
  // The sequence at which the draft last equalled its base version.
  cleanSequence BigInt               @default(0)
  baseVersionId String?
  baseVersion   Protocol?            @relation(fields: [baseVersionId], references: [id], onDelete: SetNull)
  createdAt     DateTime             @default(now())
  updatedAt     DateTime             @default(now())
  assets        Asset[]
  events        ProtocolDraftEvent[]
  lease         ProtocolEditLease?

  @@index([baseVersionId])
}

model ProtocolDraftEvent {
  lineageId  String
  sequence   BigInt
  operation  String
  requestId  String
  // [{ sectionId, before, after }]; null for a section that did not exist.
  changes    Json
  result     Json
  authorId   String?
  author     User?         @relation(fields: [authorId], references: [id], onDelete: SetNull)
  authorName String
  createdAt  DateTime      @default(now())
  draft      ProtocolDraft @relation(fields: [lineageId], references: [lineageId], onDelete: Cascade)

  @@id([lineageId, sequence])
  @@unique([lineageId, operation, requestId])
  @@index([createdAt])
  @@index([authorId])
}

model ProtocolEditLease {
  lineageId         String        @id
  draft             ProtocolDraft @relation(fields: [lineageId], references: [lineageId], onDelete: Cascade)
  // Increases whenever another tab gets the lease. The row stays after a
  // release, so that a number is never used twice.
  fence             BigInt        @default(1)
  userId            String?
  user              User?         @relation("EditLeaseHolder", fields: [userId], references: [id], onDelete: SetNull)
  username          String
  tabId             String
  expiresAt         DateTime
  lastActivityAt    DateTime
  openSectionId     String?
  // Undo reaches events after this sequence only.
  undoFrom          BigInt        @default(0)
  requestedById     String?
  requestedBy       User?         @relation("EditLeaseRequester", fields: [requestedById], references: [id], onDelete: SetNull)
  requestedByName   String?
  requestedTabId    String?
  requestedAt       DateTime?
  requestDeclinedAt DateTime?

  @@index([userId])
  @@index([requestedById])
}

// Files in storage that nothing refers to: an upload that is not used yet, or a
// file whose protocol was deleted.
model UnreferencedFile {
  key         String    @id
  deleteAfter DateTime
  claimedAt   DateTime?

  @@index([deleteAfter])
}
```

## 3. Migration

`lib/db/migrations/20261224120000_add_protocol_versions_and_drafts/migration.sql` (sorts after `20261215120000_repair_null_interview_networks`). **Ran** exactly as follows:

```sql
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
```

Notes:

- No existing row is changed. The null lineage must be handled anyway, because an old server can insert rows during a rolling deployment, so there is one rule rather than two.
- `Protocol.lineageId` is a foreign key with NO ACTION. One `deleteMany` removes a whole lineage (**ran**), and nothing can remove only its first version.
- `ProtocolDraft.lineageId` has no foreign key to `Protocol`, because a new protocol has a draft before it has a version.
- The migration uses nothing newer than partial indexes. The lock uses `hashtextextended`, which needs PostgreSQL 11.
- During a rolling deployment the old server can still store a duplicate schema 9 hash, and its `deleteProtocols` can delete an asset that only a draft uses. Tell administrators to finish the deployment before anyone edits.

### Additions to the approved data model

1. `UnreferencedFile`: files that nothing refers to. The design requires abandoned uploads to be cleaned up, and it also makes file deletion after a protocol deletion repeatable.
2. `Asset.sha256`: needed to compare resource contents at import and publication without reading every file each time.
3. `ProtocolDraft.cleanSequence` ("unpublished changes" is `sequence > cleanSequence`) and `ProtocolEditLease.undoFrom`.
4. No table for saved copies. The replaced draft moves to a new lineage without a version, named "… (saved copy)", so it can be opened, downloaded and deleted like any unpublished protocol. "Duplicate as a new protocol" uses the same function.

## 4. Rules

**Names.** `ownName` is the name in the protocol document. For existing rows `name` is the file name and must not change, because the release test compares it. New rows store the protocol's own name in both. Screens show `ownName ?? name`; exports keep `name`, so exports of existing interviews do not change. Opening a draft fills in `ownName` and `assetManifest` of an existing row from its original file. These are the only columns of a version, with the lineage columns and `liveSince`, that are ever written later.

**Live version.** The version of the lineage with the greatest `COALESCE(liveSince, importedAt)`, then the greatest version number. The new `liveSince` is at least 1 ms later than the greatest one in the lineage. An id of any version resolves to its lineage.

**Schema versions.** A draft is always schema 9. Only version 1 can be schema 8, so the partial unique index never blocks a publication or a duplicate.

**Lock order.** Hash lock (import only), lineage lock, lease row, draft row, version rows. Every change to a lineage goes through `withLineageLock`; lease renewal is the one exception, a single UPDATE. Validation, hashing, storage and file reads happen before the transaction; file deletion happens after it.

**Order inside every write.** Lock; look up `(lineageId, operation, requestId)` and return its stored result; check and extend the lease in one UPDATE; compare the sequence; write the sections; write the event. The lookup precedes the lease check so that a repeat gets its answer after the lease has moved. Refusals are not stored. The request must have the same author, otherwise the repeat is refused. Operations in the contract without a request id (`DeleteSection`, the refactors) get one from the Fresco client; that is an extension of the contract.

**Lease.** The fence increases when another tab gets the lease, and also when the same tab returns after an expiry. `undoFrom` moves to the current sequence when another person gets it or after an expiry, and stays when the same person moves to another tab. So a reload within 2 minutes keeps the undo history. The browser sends its tab id, kept in `sessionStorage`. Return the remaining milliseconds to the browser, never a time to compare with its clock. A null `userId` means that nobody has the lease.

**Undo.** Read events after `undoFrom` in order and keep two stacks. A normal write is pushed on the undo stack and empties the redo stack. `undo` moves the top of the undo stack to the redo stack; `redo` moves it back. `publish` changes neither. `discard`, `replace` and `open` empty both. The new event contains the reversed `changes` of the event it undoes and `result.of`, the sequence of that event. An undo beyond the 30 days of the event log is impossible, because a lease does not last that long in practice; if an event is missing, undo is unavailable.

**API keys.** Section documents, events, `assetManifest` and results never contain the value of a key. It is in `Asset.value`, is added only when a protocol is assembled for validation, preview or download, and a new value creates a new asset.

**Resources.** An `Asset` row never changes, except that `sha256` is filled in. A replacement creates a new asset with a new `assetId`. At import, an `assetId` that exists with other contents (hash, or key value) gets a new id, and its references in the document are rewritten before the content hash is computed. Today such a file is silently connected to the old contents.

**Files without references.** An upload is recorded in `UnreferencedFile` with `deleteAfter` 24 hours ahead, before its URL is given out (URLs last 1 hour). The transaction that starts to use a file deletes that row with `claimedAt IS NULL`; if no row is deleted, the upload has expired. Deletion of a protocol inserts its files with `deleteAfter = now` in the same transaction. The sweep claims rows in one UPDATE, deletes from storage, then deletes the rows; a claim older than 10 minutes can be claimed again. Fresco has no scheduler: the sweep runs in `after()` following import, publication, deletion and opening of a draft, and in `scripts/setup-database.ts`. The same sweep deletes events older than 30 days.

**Cache tags.** Drafts, events and leases are never cached. Import, publish and make live: `getProtocols`, `getInterviews`, `summaryStatistics`, `activityFeed`. Delete: also `getParticipants`. A draft created or discarded changes the Protocols page, which reads drafts outside the cached query. Use `safeUpdateTag` in Server Actions and `safeRevalidateTag` in route handlers.

**Limit cookie.** Written under the lineage id. Because the lineage id is the id of version 1, cookies set before the upgrade remain valid. The interview it names must be finished and belong to any version of the lineage.

**Activity.** New kinds, with the English to be written using the `writing-user-facing-text` skill: `protocolCreated {username, protocol}`, `protocolPublished {username, protocol, version}`, `protocolVersionMadeLive {username, protocol, version}`, `protocolDraftDiscarded {username, protocol}`. Existing kinds and their strict value schemas do not change. Analytics gets the schema version and version number only.

## 5. Release test

**Read** and partly **ran**. `migration-contract.mjs` needs no change. These parts do:

- `diff-exports.mjs` reports `protocolVersion: 1` in the API and `protocols.csv` in the archive as differences. Reconcile `protocolVersion` only when the baseline lacks it and it is `1`, and `protocols.csv` only when each of its rows names a protocol in the baseline with version 1. Anything else stays a difference.
- Lanes that select a protocol by file name (`interview-lane.mjs:141`, `interview-walk.mjs:194`, `localization-lane.mjs:310`) must select by the protocol's own name for new imports. The baseline phase still stores the file name, so the query accepts both.
- The upgrade run needs new checks: edit the kept schema 8 protocol, publish it, and confirm that the old interview resumes on version 1 and a new one starts on version 2.

## Plan

Each task ends with its own tests. Database tests need a real Postgres, because the behaviour is in the locks. The unit test project of Fresco has none, so task 1 adds one.

### Task 1. Schema, migration and a database test project

- Change `lib/db/schema.prisma`. Create the migration above. Change `lib/db/index.ts` to export `type TransactionClient`, derived from the extended client.
- Create `lib/db/__tests__/database/setup.ts` (creates a database, runs `prisma migrate deploy`, drops it) and a `database` project in `vitest.config.ts` that reads `TEST_DATABASE_URL`; CI provides a Postgres 17 service. The project fails when the variable is missing in CI.
- Tests: rows seeded before the migration have equal old columns; `migrate diff --exit-code` is 0; inserts with only the old columns succeed; two schema 8 rows with one hash are refused and two schema 9 rows are accepted; deleting version 1 of a longer lineage is refused.

### Task 2. Lineage and live version

- Create `lib/protocol/lineage.ts`:
  - `lineageIdOf(row: { id: string; lineageId: string | null }): string`
  - `versionNumberOf(row: { versionNumber: number | null }): number`
  - `lineageWhere(lineageId: string): Prisma.ProtocolWhereInput` (`OR: [{ id }, { lineageId }]`)
- Create `lib/protocol/liveVersion.ts`: `resolveLiveVersion(idOfAnyVersion: string, client?: TransactionClient): Promise<{ id: string; lineageId: string; versionNumber: number } | null>`.
- Create `lib/protocol/lineageLock.ts`: `withLineageLock<T>(lineageId: string, run: (tx: TransactionClient) => Promise<T>): Promise<T>`, `lockProtocolHash(tx, hash): Promise<void>`, `fillInRoot(tx, lineageId): Promise<void>`.
- Tests: null lineage resolves to itself; id of version 1 and of version 2 both give the live version; "live again" version 1 wins; unknown id gives null; 20 concurrent increments under the lock lose none, and the test fails without the lock.

### Task 3. Storage reads and files without references

- Change `lib/storage/services/AssetStorage.ts` and both layers: `readAsset(key: string): Effect<Uint8Array, AssetStorageError>` (S3 `GetObjectCommand`; UploadThing a signed URL). `confirmAsset(key)` fails when the file cannot be read, without reading its contents. A review and a publication call it for every file.
- Create `lib/storage/unreferencedFiles.ts`: `recordUpload(keys: string[]): Promise<void>`, `claimUploads(tx, keys): Promise<{ status: 'ok' } | { status: 'expired'; keys: string[] }>`, `releaseFiles(tx, keys): Promise<void>`, `sweepUnreferencedFiles(): Promise<number>`.
- Change `app/api/storage/presign/route.ts` and `onUploadComplete` in `app/api/uploadthing/core.ts` to record uploads. `app/api/assets/[key]/route.ts` also serves a recorded upload to a signed-in user.
- Before an import or a resource dialog reads an upload, `secureUploads(keys)` in the same file gives the key under which it is used. On S3 this is a copy (`AssetStorage.copyAsset`), because the upload address of the first key stays valid for an hour. The first file stays until a sweep deletes it, so that the request can be repeated.
- `cleanupUploadedFiles` becomes `releaseFiles` plus the sweep; delete `selectUnreferencedKeys.ts`.
- Tests: a claimed file is not swept; a sweep that fails in storage keeps the row; a file in use by another version or a draft is never released; a claim after the sweep has started gives `expired`.

### Task 4. Version document

- Create `lib/protocol/versionDocument.ts`: `readVersionDocument(versionId): Promise<{ status: 'ok'; document: VersionedProtocol; assets: Asset[]; namesRecovered: boolean } | { status: 'unreadable'; reason: string }>`. It uses `assetManifest`, otherwise the original file, otherwise the `Asset` rows (`namesRecovered: false`). It fills in `ownName` and `assetManifest`.
- Create `lib/protocol/sameProtocol.ts`: `sameProtocol(a: ProtocolWithAssets, b: ProtocolWithAssets): boolean`, comparing whole documents with sorted keys, and resources by `sha256`, name and type rather than by id; `lastModified` is ignored.
- Create `lib/protocol/assetHash.ts`: `ensureAssetHashes(assets): Promise<Asset[]>`.
- Tests: a schema 8 row without an original file can be migrated; a changed description is not the same protocol; the same file under another asset id is; a key with another value is not.

### Task 5. Draft store, events and undo

- Create `lib/protocol-draft/types.ts`: `Editor = { userId; username; tabId; fence: bigint }`, `StoredSections = Record<ProtocolSectionId, { document: SectionDoc; sequence: string }>`, `SectionChange = { sectionId; before: SectionDoc | null; after: SectionDoc | null }`, `DraftOperation` (string union), zod schemas for the JSON columns.
- Create `lib/protocol-draft/draftStore.ts`:
  - `readDraft(lineageId): Promise<Draft | null>`
  - `readEventsAfter(lineageId, sequence: bigint): Promise<{ events: DraftEvent[]; sequence: bigint; gap: boolean }>`; `gap` means that events were deleted and the follower must read the whole draft.
  - `applyToDraft(request: { lineageId; editor; operation; requestId; expectedSequence?: bigint; plan: (draft: Draft) => Plan }): Promise<{ status: 'applied' | 'repeated'; result } | { status: 'leaseLost'; lease } | { status: 'changed'; sequence } | { status: 'refused'; refusal }>`. `plan` is synchronous and pure. It returns the changes, the assets to connect and the result, or a refusal. The contract handlers, the multi-section write and duplicate stage are all plans.
  - `undoDraft` and `redoDraft`: `(request) => Promise<same outcomes | { status: 'nothing' }>`, and `undoState(lineageId): Promise<{ canUndo; canRedo }>`.
- Create `lib/protocol-draft/foldUndoHistory.ts`: `foldUndoHistory(events: { sequence; operation; of?: bigint }[]): { undo: bigint[]; redo: bigint[] }`.
- Draft assets follow the sections: assets that no section names are disconnected in the same write, but kept while an event that can be undone names them.
- Tests: the repeated, concurrent and lease-lost cases of `proof.ts`; a refused plan writes nothing; a plan with three sections is one event and one undo; undo, undo, redo, write, redo gives `nothing`; undo stops at `undoFrom`; no stored JSON contains a key value.

### Task 6. Lease

- Create `lib/protocol-draft/lease.ts`: `acquireLease(lineageId, person, options: { takeOver: boolean }): Promise<{ status: 'acquired'; editor; undoFrom } | { status: 'held'; lease: LeaseState }>`, `renewLease(lineageId, editor, { active: boolean; openSectionId? })`, `releaseLease`, `requestLease`, `answerLeaseRequest(lineageId, editor, 'handOver' | 'keep')`, `readLease(lineageId): Promise<LeaseState>`, `checkLease(tx, lineageId, editor): Promise<boolean>`.
- `LeaseState = { holder: { username; isYou; sameTab } | null; expiresInMs; idleMs; openSectionId; canStartNow; request: { username; isYou; state: 'waiting' | 'kept' } | null }`. Constants: `LEASE_MS = 120_000`, `IDLE_MS = 600_000`.
- The acquire statement is the one in `store.ts`. A take-over with `takeOver` is allowed for the same person, or after 10 minutes without activity. Handing over gives the lease to the tab that asked, in the same UPDATE.
- Tests: the race, take-over, second tab and account deletion cases of `proof.ts`; renewal cannot revive an expired lease; renewal with `active: false` does not change `idleMs`; after "keep" the request says `kept`; run once with a server time zone that is not UTC.

### Task 7. Opening, creating, migrating, discarding and copying a draft

- Create `lib/protocol-draft/openDraft.ts`:
  - `createProtocol({ document, person }): Promise<{ lineageId }>` (id from `createId()`)
  - `openDraft(lineageId, versionId?): Promise<{ status: 'open' } | { status: 'needsMigration'; preview: MigrationPreview } | { status: 'refused'; refusal: MigrationRefusal }>`; it does not replace an existing draft.
  - `confirmMigration({ lineageId, authoringLocale, person })`
  - `discardDraft({ lineageId, editor, requestId })`: sections return to the live version, or the lineage is deleted when it has no version.
  - `copyDraft({ lineageId, name, person }): Promise<{ lineageId }>`
- Create `lib/protocol-draft/migrateForEditing.ts`: `migrateForEditing(source, authoringLocale): Promise<{ status: 'ok'; document; optionValueChanges: { owner; attribute; from; to }[] } | MigrationRefusal>`. Steps: `dataFileAssetIds`, read only those files, `collectMigrationResources(protocol, files, allStoredIds)`, `migrateProtocol(document, 9, resources)`, then `changeLocale('en' → authoringLocale)` from the locale operations that move to `protocol-builder-core`. `MigrationRefusal.kind`: `content` (`MigrationContentRefusedError`, with `problems`), `file` (`MigrationResourceError`, with `problem`), `other`.
- The migration makes new object ids each time, so store its result on confirmation and do not compare it with the preview.
- Tests: only data files are read; a missing file gives `file`; two opens at once give one draft; the schema 8 row is byte-identical afterwards; Spanish leaves no `en` in the localization.

### Task 8. Publication and live version

- Create `lib/protocol-draft/publish.ts`: `reviewDraft(lineageId): Promise<PublishReview>` and `publishDraft({ lineageId, editor, requestId, reviewedSequence, note }): Promise<{ status: 'published' | 'repeated'; versionId; versionNumber } | { status: 'unchanged' } | { status: 'invalid'; issues } | { status: 'missingFiles'; assets } | { status: 'changed'; sequence } | { status: 'leaseLost'; lease }>`.
- Create `lib/protocol/shapeChanges.ts`: `shapeChanges(from: Codebook, to: Codebook): ShapeChange[]` (type, attribute or option removed; attribute type changed), by id.
- Create `actions/protocolVersions.ts`: `makeVersionLive({ lineageId, versionId })`, and the entry points that the browser calls, with the sign-in check, the activity record, the cache tags and the sweep: `reviewPublication(lineageId)` and `publishProtocol({ lineageId, tabId, fence, requestId, reviewedSequence, note })`.
- Validate the assembled draft at `reviewedSequence` before the transaction. Inside it, fill in the root, take the greatest number plus one, and use the lineage id as the row id for version 1.
- Tests: the publication cases of `proof.ts`; a changed description publishes although the hash is equal; unchanged gives `unchanged`; an unreadable file blocks; an interview started before stays on its version.

### Task 9. Import

- Create `actions/importProtocol.ts`, replacing `getProtocolByHash`, `getNewAssetIds` and `insertProtocol`: `inspectImport(...)` returns `alreadyHere`, `resembles` (candidates with their reason: hash, own name or shared resources), `new`, or `draftOnly` with what is missing; `importProtocol({ ..., target: { kind: 'separate' } | { kind: 'nextVersion'; lineageId; editor } })`.
- "Next version" replaces the draft and is then published through review; it does not bypass task 8. A changed draft is copied first. A schema 8 file is migrated for this target, and stored unchanged for `separate`.
- The server validates the document and hashes the files itself. Do not report every P2002 as "already exists".
- Change `hooks/useProtocolImport.tsx`, `utils/protocolImport.tsx`, `schemas/protocol.ts`.
- Tests: four at once give one row; same hash with another description is `resembles`; an invalid document sent directly to the action is refused; an asset id with other contents gets a new id and the references follow.

### Task 10. Deletion and reset

Done with tasks 1 to 3: `deleteProtocols` takes lineage ids, locks the lineages and deletes their drafts; the collection of files; the changes to `resetDatabase.ts` and `reset.ts`; the lineage ids in `DeleteProtocolsDialog.tsx`. Left for this task: `getDeletionSummary`, and `expected` with its `changed` result. Both must be finished before task 8 can be used from a screen.

- `actions/protocols.ts`: `getDeletionSummary(lineageIds)` (per version: interviews, not exported, in progress; editor; unpublished changes) and `deleteProtocols({ lineageIds, expected })`, where `expected` contains the interview counts and draft sequences that the dialog showed; a difference returns `changed`.
- Collect the files in the transaction: assets with no version and no draft left, plus original files. Delete rows, then `releaseFiles`, then sweep after the commit.
- `lib/db/resetDatabase.ts`: add `protocolDraft` (events and leases cascade) and `unreferencedFile`. `actions/reset.ts`: collect their keys too, and send S3 deletions in groups of at most 1000 keys.
- `DeleteProtocolsDialog.tsx` changes from hashes to lineage ids.
- Tests: a shared asset survives; an asset that only another draft uses survives (the current `every` query deletes it); an interview started after the dialog opened gives `changed`; reset leaves no row in any new table.

### Task 11. Interviews, links and queries

- `actions/interviews.ts` `createInterview` resolves the live version first and connects that id. `getIncompleteInterviewUrlData`, `queries/storageProvider.ts` (also counts drafts), `queries/summaryStatistics.ts` (counts lineages), `queries/protocols.ts` (one entry per lineage with its versions), `queries/interviews.ts` (version, filter by lineage), `app/api/generate-test-interviews/route.ts`.
- `lib/limitInterviewsCookie.ts`: `setLimitInterviewsCookie(lineageId, interviewId)`, `getLimitedInterviewId(lineageId)`; five callers pass `lineageIdOf(protocol)`, and the onboarding route resolves the id in its URL first.
- New `Protocol` columns must not reach the participant: use an explicit `select` in `getInterviewById`.
- Tests: links with the id of version 1 and version 2 both start on the live version; a cookie from before the upgrade still limits; the interview payload contains no note, publisher or manifest.

### Task 12. Data API

- `protocolId` and `protocol.id` are the lineage id in both interview routes; `protocolVersion: number` is new. Filters: `protocolId` (any version's id resolves to the lineage) and `protocolVersion` (a positive integer, otherwise 400). `protocols-meta`: one entry per lineage with its live version's name, plus `protocolVersion` and `versions: { protocolVersion, publishedAt }[]`.
- Update the API reference in the documentation, in English only.
- Tests: two versions give one `protocolId`; the filter returns both or one; an existing protocol's response has only the new key added.

### Task 13. Export

- `packages/shared-consts/src/session.ts` and `export-process.ts`: `ncProtocolVersionProperty = 'networkCanvasProtocolVersion'`, and the reserved ego column.
- `packages/network-exporters`: `InterviewExportInput` gains `protocolKey: string` and `protocolVersion?: number`, and `protocolHash` moves to the protocol. Protocols are looked up and grouped by `protocolKey`; `protocolUID` stays the hash. `ProtocolRepository` takes keys. Rename `collectProtocolHashes.ts` to `collectProtocolKeys.ts`. GraphML gets `nc:protocolVersion` and the ego CSV its last column, only when a version is given.
- Interviewer passes its hash as `protocolKey` and no version, so its files do not change.
- `lib/export/*Repository.ts` use the row id. The frozen schema 8 exporter stays keyed by hash, protected by the partial index.
- `lib/export/runBatchedExport.ts` adds `protocols.csv` once, from the batch stream: interview id, protocol id, version, name, schema version, content hash. Add the event to `lib/export/streamProtocol.ts`, which silently drops events that it does not know. Options: `includeProtocolFiles`, `excludeTestInterviews`.
- Changeset for the two packages, Interviewer and Fresco, in the normal lane.
- Tests: two versions with one hash but different names are exported under their own names and versions; Interviewer's files are unchanged; schema 8 files are byte-identical apart from `protocols.csv`; more than 200 interviews still give one `protocols.csv`.

### Task 14. Activity and release test

- `ActivityFeed/{types,utils,messages}.ts` and `i18n/activityDetails.ts`: the four kinds of section 4.
- The changes of section 5, with cases in `scripts/release-test/fresco-release-test-lane-contracts.test.mjs`: version 1 is reconciled, version 2 on an old interview is a difference, and `protocols.csv` with an unknown protocol is a difference.

Order: 1; then 2 and 3; then 4, 5 and 6; then 7; then 8, 9 and 10. Tasks 11, 12 and 13 need only task 2. Task 14 is last.

## Needs from other parts

- `changeLocale` (`apps/architect/src/ducks/modules/protocol/localeOperations.ts`) and `downloadRefusal` (`apps/architect/src/utils/downloadRefusal.ts`) must move to a shared package before tasks 7 and the draft download.
- The planning logic in `packages/protocol-builder/src/testing/host/protocolStore.ts` (submit, create, delete, refactor) must become pure functions in `protocol-builder-core`, so that `applyToDraft` can use them and the test host and Fresco cannot differ.

## Decisions for the maintainer

1. A saved copy is a new unpublished protocol rather than a separate kind of record.
2. Loading a file as the next version goes through the draft and the publish review.
3. A person's name on an old version is lost when their account is deleted, because the design has only `publishedById` and the log is deleted after 30 days. The activity feed keeps it.
