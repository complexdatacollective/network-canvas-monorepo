import { isEqual } from 'es-toolkit';

import {
  parseSectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/** The page that shows what one step through the history changed. */
export function placeOfChange(
  changed: readonly ProtocolSectionId[],
  before: CurrentProtocol,
  after: CurrentProtocol,
): EditorPlace {
  if (!isEqual(before.localization, after.localization)) {
    return { page: 'languages' };
  }
  const refs = changed.map((id) => parseSectionId(id));
  const stageIds = refs.flatMap((ref) =>
    ref.kind === 'stage' ? [ref.stageId] : [],
  );
  const [stageId] = stageIds;
  if (stageId !== undefined && stageIds.length === 1) {
    return after.stages.some(({ id }) => id === stageId)
      ? { page: 'stages', stageId }
      : { page: 'stages' };
  }
  if (!isEqual(before.interfaceText, after.interfaceText)) {
    return { page: 'languages' };
  }
  const kinds = new Set(refs.map(({ kind }) => kind));
  if (kinds.has('assets')) return { page: 'resources' };
  if (Array.from(kinds).some((kind) => kind.startsWith('codebook'))) {
    return { page: 'codebook' };
  }
  if (kinds.has('stage') || kinds.has('stageOrder')) return { page: 'stages' };
  return { page: 'details' };
}
