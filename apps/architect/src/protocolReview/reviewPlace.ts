import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import { placeToPath } from '~/protocolBuilder/editorPlaces';

const STAGE_PATH = /^\/protocol\/stage\/([^/?#]+)$/u;

/**
 * A screen that the review is opened from, other than the Stages screen: one
 * stage's editor or the Codebook page. There, the review starts on the
 * problems that the researcher chose to fix themselves on that screen. Null
 * for any other route.
 */
export const reviewPlaceAt = (location: string): EditorPlace | null => {
  if (location === placeToPath({ page: 'codebook' })) {
    return { page: 'codebook' };
  }
  const stage = STAGE_PATH.exec(location)?.[1];
  if (stage === undefined || stage === 'new') return null;
  return { page: 'stage', stageId: decodeURIComponent(stage) };
};
