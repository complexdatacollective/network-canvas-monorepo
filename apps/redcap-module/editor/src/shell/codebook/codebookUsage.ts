import {
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  type EntityAttributeReferenceHit,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import {
  assembledProtocol,
  sectionReferenceAt,
  type CodebookSubject,
  type SectionReference,
} from '@codaco/studio-sync/section-references';
import {
  parseSectionId,
  type ProtocolSectionId,
} from '@codaco/studio-sync/taxonomy';

import { codebookSectionId } from '../../host/protocolStore.ts';

export type Use =
  | Readonly<{ kind: 'stage'; stageId: string }>
  | Readonly<{
      kind: 'validation';
      subject: CodebookSubject;
      variableId: string;
    }>
  | Readonly<{ kind: 'shape'; typeId: string }>
  | Readonly<{ kind: 'elsewhere' }>;

export type CodebookUsage = Readonly<{
  variable(subject: CodebookSubject, variableId: string): readonly Use[];
  entityType(entity: 'node' | 'edge', typeId: string): readonly Use[];
}>;

type HitSubject = EntityAttributeReferenceHit['subject'];

// Unresolved hits count, as the host's `variableReferences` treats them: something may still name the variable.
function hitMatches(
  hit: HitSubject,
  subject: CodebookSubject,
  unresolved: boolean,
): boolean {
  if (hit === undefined) return unresolved;
  if (hit.entity === 'ego') return subject.entity === 'ego';
  if (hit.entity !== 'node' && hit.entity !== 'edge') return unresolved;
  if (hit.type === undefined) return unresolved;
  if (subject.entity === 'ego') return false;
  return hit.entity === subject.entity && hit.type === subject.type;
}

function useOf(reference: SectionReference): Use {
  const ref = parseSectionId(reference.sectionId);
  if (ref.kind === 'stage') return { kind: 'stage', stageId: ref.stageId };
  const [where, owner] = reference.path;
  if (
    (ref.kind === 'codebookNode' ||
      ref.kind === 'codebookEdge' ||
      ref.kind === 'codebookEgo') &&
    where === 'variables' &&
    typeof owner === 'string'
  )
    return {
      kind: 'validation',
      subject:
        ref.kind === 'codebookEgo'
          ? { entity: 'ego' }
          : {
              entity: ref.kind === 'codebookNode' ? 'node' : 'edge',
              type: ref.typeId,
            },
      variableId: owner,
    };
  if (ref.kind === 'codebookNode' && where === 'shape')
    return { kind: 'shape', typeId: ref.typeId };
  return { kind: 'elsewhere' };
}

function uses(
  references: readonly SectionReference[],
  except?: ProtocolSectionId,
): Use[] {
  const seen = new Map<string, Use>();
  for (const reference of references) {
    if (reference.sectionId === except) continue;
    const found = useOf(reference);
    seen.set(JSON.stringify(found), found);
  }
  return [...seen.values()];
}

export function codebookUsage(
  sections: Readonly<Record<string, SectionDoc>>,
): CodebookUsage {
  const { protocol, stageIds } = assembledProtocol(sections);
  const attributeHits = collectEntityAttributeReferences(protocol);
  const typeHits = collectEntityTypeReferences(protocol);
  const at = (path: (string | number)[]) => sectionReferenceAt(path, stageIds);
  return {
    variable: (subject, variableId) =>
      uses(
        attributeHits
          .filter(
            (hit) =>
              hit.variableId === variableId &&
              hitMatches(hit.subject, subject, true),
          )
          .map((hit) => at(hit.path)),
      ),
    entityType: (entity, typeId) => {
      const subject: CodebookSubject = { entity, type: typeId };
      return uses(
        [
          ...typeHits
            .filter((hit) => hit.entity === entity && hit.typeId === typeId)
            .map((hit) => at(hit.path)),
          ...attributeHits
            .filter((hit) => hitMatches(hit.subject, subject, false))
            .map((hit) => at(hit.path)),
        ],
        codebookSectionId(subject),
      );
    },
  };
}
