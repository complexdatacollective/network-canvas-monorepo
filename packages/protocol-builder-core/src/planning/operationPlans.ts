import { isRecord } from '@codaco/shared-consts';

import { applyProtocolOperation } from '../operations/applyProtocolOperation.ts';
import type {
  OperationRefusal,
  ProtocolOperation,
} from '../operations/types.ts';
import { contentHash, type SectionDoc } from '../sections/apply.ts';
import { withPlaceholderAssetKeyEntries } from '../sections/protocolDocument.ts';
import {
  ASSETS_SECTION,
  protocolSections,
} from '../sections/protocolSections.ts';
import type { ProtocolSectionId } from '../sections/taxonomy.ts';
import { sectionShapeIssues } from '../sections/validation.ts';
import { assembledCurrentProtocol } from './assembledCurrentProtocol.ts';
import type {
  Blocked,
  InvalidSection,
  PlanContext,
  PlannedWrites,
  SectionWrite,
} from './types.ts';

const NOTHING_OWNED: ReadonlySet<ProtocolSectionId> =
  new Set<ProtocolSectionId>();

/**
 * An operation on the whole protocol, as the sections that it changes. An
 * operation that changes nothing plans no writes. `revision` names the state
 * of the protocol, for an operation that was made from one state only.
 */
export function planOperation(
  { documents, access }: PlanContext,
  operation: ProtocolOperation,
  revision: string,
):
  | PlannedWrites
  | Readonly<{ status: 'refused'; refusal: OperationRefusal }>
  | Blocked
  | InvalidSection {
  const before = assembledCurrentProtocol(documents);
  const result = applyProtocolOperation(before, operation, { revision });
  if (result.status === 'refused') return result;
  // Both sides are split from a whole protocol, because assembling one leaves
  // out shared words that no stage shows, which this operation did not change.
  const sectionsBefore = protocolSections(before);
  const sectionsAfter = protocolSections(result.protocol);
  if (operation.type === 'replaceProtocol') {
    sectionsAfter.set(
      ASSETS_SECTION,
      withStoredKeyValues(
        sectionsAfter.get(ASSETS_SECTION) ?? {},
        sectionsBefore.get(ASSETS_SECTION) ?? {},
      ),
    );
  }
  const writes = changedSections(sectionsBefore, sectionsAfter);
  if (operation.type === 'replaceProtocol') {
    // The only operation whose documents the client wrote.
    for (const [id, document] of writes) {
      if (document === undefined) continue;
      const issues = sectionShapeIssues(
        id,
        id === ASSETS_SECTION
          ? withPlaceholderAssetKeyEntries(document)
          : document,
      );
      if (issues.length > 0) {
        return { status: 'invalidShape', sectionId: id, issues };
      }
    }
  }
  const blocked = access.blockedBy(
    writes.map(([id]) => id),
    NOTHING_OWNED,
  );
  return blocked.length > 0
    ? { status: 'blocked', blocked }
    : { status: 'ok', writes };
}

/** Adds resources to the protocol without a stage that uses them. */
export function planCommitResources(
  { documents, access }: PlanContext,
  assetEntries: Readonly<Record<string, unknown>>,
): PlannedWrites | Blocked {
  const blocked = access.blockedBy([ASSETS_SECTION], NOTHING_OWNED);
  return blocked.length > 0
    ? { status: 'blocked', blocked }
    : {
        status: 'ok',
        writes: [
          [ASSETS_SECTION, { ...documents[ASSETS_SECTION], ...assetEntries }],
        ],
      };
}

function changedSections(
  before: ReadonlyMap<ProtocolSectionId, SectionDoc>,
  after: ReadonlyMap<ProtocolSectionId, SectionDoc>,
): SectionWrite[] {
  const written = [...after].filter(([id, document]) => {
    const previous = before.get(id);
    return (
      previous === undefined ||
      (previous !== document && contentHash(previous) !== contentHash(document))
    );
  });
  const removed = [...before.keys()].filter((id) => !after.has(id));
  return [...written, ...removed.map((id) => [id, undefined] as const)];
}

/**
 * The submitted `assets` section without any value that it gives to an API
 * key. A stored key stays as the host stores it, and a key that is not stored
 * is written without a value, because only a staged resource supplies one.
 */
function withStoredKeyValues(
  submitted: SectionDoc,
  stored: SectionDoc,
): SectionDoc {
  return Object.fromEntries(
    Object.entries(submitted).map(([id, asset]) => {
      if (!isRecord(asset) || asset.type !== 'apikey') return [id, asset];
      const previous = Object.hasOwn(stored, id) ? stored[id] : undefined;
      if (isRecord(previous) && previous.type === 'apikey') {
        return [id, { ...previous, name: asset.name }];
      }
      const { value: _submitted, ...withoutValue } = asset;
      return [id, withoutValue];
    }),
  );
}
