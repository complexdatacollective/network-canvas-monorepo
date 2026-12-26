import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import { pathToPlace } from '~/protocolBuilder/editorPlaces';

/**
 * A screen that the review is opened from, other than the Stages screen: one
 * stage's editor or the Codebook page. There, the review starts on the
 * problems that the researcher chose to fix themselves on that screen. Null
 * for any other route.
 */
export const reviewPlaceAt = (location: string): EditorPlace | null => {
  const place = pathToPlace(location, '');
  return place?.page === 'stage' || place?.page === 'codebook' ? place : null;
};
