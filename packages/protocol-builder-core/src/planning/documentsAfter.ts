import type { SectionDoc } from '../sections/apply.ts';
import type { SectionWrite } from './types.ts';

/** A copy of the sections as `writes` leave them. */
export function documentsAfter(
  documents: Readonly<Record<string, SectionDoc>>,
  writes: readonly SectionWrite[],
): Record<string, SectionDoc> {
  const next = { ...documents };
  for (const [id, document] of writes) {
    if (document === undefined) delete next[id];
    else next[id] = document;
  }
  return next;
}
