import { type EdgeColor, EdgeColorSequence } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { SectionDoc } from '../sections/apply.ts';
import {
  parseSectionId,
  type ProtocolSectionId,
} from '../sections/taxonomy.ts';
import { sectionShapeIssues } from '../sections/validation.ts';
import type { PlanContext, SectionWrite } from './types.ts';

/**
 * A valid stage as it is stored: without values that are `undefined` or empty
 * objects. An empty array stays, because a list that the researcher emptied is
 * still a list, and the schema requires some of them. A stage that is not valid
 * without its empty objects, such as one with a required string that nobody has
 * written yet, is stored as it is.
 */
export function stageAsStored(
  id: ProtocolSectionId,
  stage: SectionDoc,
): SectionDoc {
  const stored = withoutEmptyValues(stage);
  return stored === stage || sectionShapeIssues(id, stored).length > 0
    ? stage
    : stored;
}

/** `record` itself when it has nothing to leave out. */
function withoutEmptyValues(record: SectionDoc): SectionDoc {
  const entries = Object.entries(record);
  const kept = entries.flatMap(([key, value]): [string, unknown][] => {
    const next = withoutEmptyValuesInside(value);
    const isEmpty =
      next === undefined || (isRecord(next) && Object.keys(next).length === 0);
    return isEmpty ? [] : [[key, next]];
  });
  return kept.length === entries.length &&
    kept.every(([key, value]) => value === record[key])
    ? record
    : Object.fromEntries(kept);
}

function withoutEmptyValuesInside(value: unknown): unknown {
  if (Array.isArray(value)) {
    const next = value.map(withoutEmptyValuesInside);
    return next.every((item, index) => item === value[index]) ? value : next;
  }
  return isRecord(value) ? withoutEmptyValues(value) : value;
}

/**
 * `writes`, with a color for each new edge type that has none: the next one in
 * the sequence after the edge types that the protocol has and those that come
 * earlier in `writes`.
 */
export function withEdgeTypeColors(
  documents: PlanContext['documents'],
  writes: readonly SectionWrite[],
): SectionWrite[] {
  let edgeTypes = Object.keys(documents).filter(isEdgeType).length;
  return writes.map((write): SectionWrite => {
    const [id, document] = write;
    if (
      document === undefined ||
      documents[id] !== undefined ||
      !isEdgeType(id)
    ) {
      return write;
    }
    const color = edgeColorAt(edgeTypes);
    edgeTypes += 1;
    return document.color === undefined ? [id, { ...document, color }] : write;
  });
}

const isEdgeType = (id: string): boolean =>
  parseSectionId(id).kind === 'codebookEdge';

const edgeColorAt = (index: number): EdgeColor =>
  EdgeColorSequence[index % EdgeColorSequence.length] ?? EdgeColorSequence[0];
