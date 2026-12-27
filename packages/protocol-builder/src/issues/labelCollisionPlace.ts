import type { LabelCollision } from '@codaco/protocol-validation';

import type { EditorPlace } from '../host/editorHost.ts';

/** Where the pair is fixed: the editor that owns them, or the translations. */
export const labelCollisionPlace = (
  collision: LabelCollision,
  defaultLocale: string,
): EditorPlace => {
  const { locale } = collision.duplicate;
  if (locale !== defaultLocale) {
    return {
      page: 'translations',
      missing: { kind: 'all' },
      focusedLocale: locale,
    };
  }
  return collision.kind === 'disease'
    ? { page: 'stage', stageId: collision.stageId }
    : {
        page: 'codebook',
        link: { ...collision.subject, attribute: collision.variableId },
      };
};
