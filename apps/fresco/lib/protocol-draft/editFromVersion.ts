import type { CurrentProtocol } from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import {
  type Draft,
  type NotWritten,
  readDraft,
  store,
  writeOnce,
} from '~/lib/protocol-draft/draftStore';
import { acquireLease, type LeaseState } from '~/lib/protocol-draft/lease';
import {
  openDraft,
  storeCopy,
  writesToReplace,
} from '~/lib/protocol-draft/openDraft';
import type { LostNames, Person } from '~/lib/protocol-draft/types';
import { lineageWhere } from '~/lib/protocol/lineage';
import { readVersionDocument } from '~/lib/protocol/versionDocument';

type EditFromVersion = Readonly<{
  lineageId: string;
  versionId: string;
  person: Person;
  requestId: string;
  /** The name of the copy that keeps a changed draft, or null to ask first. */
  savedCopyName: ((name: string) => string) | null;
}>;

type Edited =
  | ({ status: 'open'; savedCopy: string | null } & LostNames)
  | { status: 'hasChanges' }
  | { status: 'held'; lease: LeaseState }
  | { status: 'unavailable' };

const hasChanges = ({ sequence, cleanSequence }: Draft) =>
  sequence > cleanSequence;

async function readSource(lineageId: string, versionId: string) {
  const version = await prisma.protocol.findFirst({
    where: { AND: [{ id: versionId }, lineageWhere(lineageId)] },
    select: { id: true },
  });
  if (!version) return null;
  const read = await readVersionDocument(versionId);
  if (read.status !== 'ok' || read.document.schemaVersion !== 9) return null;
  const document: CurrentProtocol = read.document;
  const lostNames: LostNames = read.namesLost ? { namesLost: true } : {};
  return {
    document,
    assets: read.assets.map(({ key }) => key),
    lostNames,
  };
}

/**
 * Makes the draft equal to a version, for the person who then edits it. A
 * draft with unpublished changes becomes a protocol of its own, so that nothing
 * is lost. A version of an older schema is `unavailable`.
 *
 * The caller records the copy and updates the cached queries.
 */
export async function editFromVersion({
  lineageId,
  versionId,
  person,
  requestId,
  savedCopyName,
}: EditFromVersion): Promise<Edited> {
  const source = await readSource(lineageId, versionId);
  if (source === null) return { status: 'unavailable' };
  const { document, assets, lostNames } = source;

  const existing = await readDraft(lineageId);
  // Before the lease is taken, so that nobody edits while the person decides.
  if (existing && hasChanges(existing) && savedCopyName === null) {
    return { status: 'hasChanges' };
  }
  // A draft that exists is replaced below, when this person has the lease.
  const opened: Awaited<ReturnType<typeof openDraft>> = existing
    ? { status: 'open' }
    : await openDraft(lineageId, versionId);
  if (opened.status !== 'open') return { status: 'unavailable' };
  const lease = await acquireLease(lineageId, person, { takeOver: false });
  if (lease.status === 'held') return lease;
  if (lease.status === 'noDraft') return { status: 'unavailable' };

  const request = { lineageId, editor: lease.editor, requestId };
  const outcome: Edited | { status: 'repeated' } | NotWritten = await writeOnce(
    request,
    'replace',
    async (tx, draft): Promise<Edited> => {
      const isChanged = hasChanges(draft);
      if (!isChanged && draft.baseVersionId === versionId) {
        return {
          status: 'open',
          savedCopy: null,
          ...(opened.namesLost && lostNames),
        };
      }
      if (isChanged && savedCopyName === null) return { status: 'hasChanges' };
      let savedCopy: string | null = null;
      if (isChanged && savedCopyName !== null) {
        savedCopy = savedCopyName(draft.name ?? '');
        await storeCopy(tx, draft, savedCopy);
      }
      await store(tx, draft, request, {
        operation: 'replace',
        writes: writesToReplace(draft, document),
        assets,
        resultWith: {},
      });
      await tx.$executeRaw`
        UPDATE "ProtocolDraft"
        SET "cleanSequence" = sequence, "baseVersionId" = ${versionId}
        WHERE "lineageId" = ${lineageId}`;
      return { status: 'open', savedCopy, ...lostNames };
    },
  );
  switch (outcome.status) {
    case 'repeated':
      return { status: 'open', savedCopy: null, ...lostNames };
    case 'leaseLost':
      return { status: 'held', lease: outcome.lease };
    case 'noDraft':
    case 'requestIdTaken':
      return { status: 'unavailable' };
    case 'open':
    case 'hasChanges':
    case 'held':
    case 'unavailable':
    default:
      return outcome;
  }
}
