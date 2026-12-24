import type { CurrentProtocol } from '@codaco/protocol-validation';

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
  const result = applyProtocolOperation(
    before,
    operation.type === 'replaceProtocol'
      ? {
          ...operation,
          protocol: withStoredKeyValues(operation.protocol, before),
        }
      : operation,
    { revision },
  );
  if (result.status === 'refused') return result;
  // Both sides are split from a whole protocol, because assembling one leaves
  // out shared words that no stage shows, which this operation did not change.
  const writes = changedSections(
    protocolSections(before),
    protocolSections(result.protocol),
  );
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
 * `next` with the value of each API key as the host stores it. A host may
 * give its clients a placeholder instead of the value, or no value, and no
 * replacement of a protocol changes a key.
 */
function withStoredKeyValues(
  next: CurrentProtocol,
  stored: CurrentProtocol,
): CurrentProtocol {
  if (next.assetManifest === undefined) return next;
  const assetManifest = Object.fromEntries(
    Object.entries(next.assetManifest).map(([id, asset]) => {
      const previous = stored.assetManifest?.[id];
      return [
        id,
        asset.type === 'apikey' && previous?.type === 'apikey'
          ? { ...previous, name: asset.name }
          : asset,
      ];
    }),
  );
  return { ...next, assetManifest };
}
