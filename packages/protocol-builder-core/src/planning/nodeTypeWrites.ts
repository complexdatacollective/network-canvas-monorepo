import type { SectionDoc } from '../sections/apply.ts';
import { parseSectionId, sectionId } from '../sections/taxonomy.ts';
import type { PlanContext, SectionWrite } from './types.ts';

/** The node types that `change` gives a new document, as sections to write. */
export const nodeTypeWrites = (
  documents: PlanContext['documents'],
  change: (nodeType: SectionDoc) => SectionDoc,
): SectionWrite[] =>
  Object.entries(documents).flatMap(([id, document]) => {
    const ref = parseSectionId(id);
    if (ref.kind !== 'codebookNode') return [];
    const next = change(document);
    return next === document ? [] : [[sectionId(ref), next] as const];
  });
