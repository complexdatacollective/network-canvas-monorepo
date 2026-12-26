import { get, isEqual } from 'es-toolkit/compat';

import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { StageDraft } from '@codaco/protocol-builder/form/stageDraftStore';
import { mergeSection } from '@codaco/protocol-builder/state/stagedCodebook';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/**
 * Whether another person has changed the same shared wording or the same part
 * of the codebook as the unsaved stage, so that saving it would replace their
 * change. `openedWording` is the shared wording before they could change it.
 */
export function isSharedChangedTwice(
  { codebook, interfaceText }: Pick<StageDraft, 'codebook' | 'interfaceText'>,
  protocol: CurrentProtocol,
  openedWording: CurrentProtocol['interfaceText'],
): boolean {
  const sections = new Map<string, Record<string, unknown>>(
    protocolSections(protocol),
  );
  return (
    interfaceText.some(
      ({ group, key }) =>
        !isEqual(
          get(protocol.interfaceText, [group, key]),
          get(openedWording, [group, key]),
        ),
    ) ||
    Object.entries(codebook).some(([id, { base, edited, fills }]) => {
      const stored = sections.get(id);
      if (base === null || stored === undefined) return false;
      // Changes to different parts give the same result in either order.
      return !isEqual(
        mergeSection({ base, edited, fills }, stored),
        mergeSection({ base, edited: stored }, edited),
      );
    })
  );
}
