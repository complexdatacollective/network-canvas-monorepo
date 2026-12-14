import {
  protocolSections,
  type SplittableProtocol,
} from '@codaco/protocol-builder/host/protocolSections';
import type { SectionIssue } from '@codaco/protocol-builder/state/hooks';
import { contentHash } from '@codaco/studio-sync/apply';
import { assembleProtocolSections } from '@codaco/studio-sync/protocol-document';
import { sectionShapeIssues } from '@codaco/studio-sync/section-validation';
import type { ProtocolSectionId } from '@codaco/studio-sync/taxonomy';

import { persistWith } from './handlers.ts';
import type { RedcapProtocolStore, SectionWrite } from './protocolStore.ts';
import type { RedcapProject } from './redcapProject.ts';
import type { RedcapIssue } from './redcapRules.ts';

export type ProtocolChange<R> = (
  protocol: Readonly<Record<string, unknown>>,
) =>
  | Readonly<{ status: 'write'; protocol: SplittableProtocol }>
  | Readonly<{ status: 'refuse'; refusal: R }>;

export type RewriteOutcome<R> =
  | Readonly<{ status: 'written' }>
  | Readonly<{ status: 'unchanged' }>
  | Readonly<{ status: 'refused'; refusal: R }>
  | Readonly<{ status: 'held'; sectionIds: readonly ProtocolSectionId[] }>
  | Readonly<{ status: 'invalid'; issues: readonly SectionIssue[] }>
  | Readonly<{ status: 'redcap'; issues: readonly RedcapIssue[] }>
  | Readonly<{ status: 'conflict' }>;

export type ProtocolRewriter = <R>(
  change: ProtocolChange<R>,
) => Promise<RewriteOutcome<R>>;

type Refusal<R> = Exclude<
  RewriteOutcome<R>,
  Readonly<{ status: 'written' }> | Readonly<{ status: 'unchanged' }>
>;

export function protocolRewriter(
  store: RedcapProtocolStore,
  project: RedcapProject,
): ProtocolRewriter {
  return async <R>(change: ProtocolChange<R>) => {
    if (project.conflict) return { status: 'conflict' };
    let unchanged = false;
    const outcome = await store.write<Refusal<R>, void>(
      () => {
        const documents = store.documents();
        const result = change(assembleProtocolSections(documents));
        if (result.status === 'refuse')
          return {
            status: 'refuse',
            refusal: { status: 'refused', refusal: result.refusal },
          };
        const writes: SectionWrite[] = [];
        for (const [id, document] of protocolSections(result.protocol)) {
          const before = documents[id];
          if (
            before === undefined ||
            contentHash(before) !== contentHash(document)
          )
            writes.push([id, document]);
        }
        const held = writes.map(([id]) => id).filter((id) => store.isHeld(id));
        if (held.length > 0)
          return {
            status: 'refuse',
            refusal: { status: 'held', sectionIds: held },
          };
        const issues = writes.flatMap(([id, document]) =>
          document === undefined ? [] : sectionShapeIssues(id, document),
        );
        if (issues.length > 0)
          return { status: 'refuse', refusal: { status: 'invalid', issues } };
        unchanged = writes.length === 0;
        return { status: 'write', writes };
      },
      async (documents) => {
        if (unchanged) return { status: 'stored', sequence: 0n };
        return persistWith<Refusal<R>>(
          project,
          () => ({ status: 'conflict' }),
          (issues) => ({ status: 'redcap', issues }),
        )(documents);
      },
      () => undefined,
    );
    if (outcome.status === 'refused') return outcome.refusal;
    return unchanged ? { status: 'unchanged' } : { status: 'written' };
  };
}
