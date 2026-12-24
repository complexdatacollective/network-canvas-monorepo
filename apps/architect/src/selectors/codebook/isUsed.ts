import { createSelector } from '@reduxjs/toolkit';

import {
  type IsUsedMap,
  variableUsageOf,
} from '@codaco/protocol-builder-core/derived/usage';
import { readStageDraft } from '~/components/StageEditor/stageDraftBeacon';
import type { RootState } from '~/ducks/store';

import { getProtocol } from '../protocol';

/**
 * Shallow map equality for `getIsUsed`'s `resultEqualityCheck`: same variable
 * ids mapping to the same booleans. Values are always booleans, so a key
 * missing from `b` reads as `undefined` and fails the comparison.
 */
const isUsedMapEquals = (a: IsUsedMap, b: IsUsedMap): boolean => {
  if (a === b) return true;
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every((key) => a[key] === b[key]);
};

/**
 * The stage the editor is holding, if one is open.
 *
 * Not Redux state: the editor is the protocol-builder package's and its
 * document lives in that form's own store, published to a beacon as it changes
 * (`stageDraftBeacon`). Read as an input selector so that every evaluation of
 * this selector — including the ones a codebook refusal makes from a thunk —
 * sees the draft as it stands, and so that a new reading invalidates the memo
 * the way a Redux input would.
 */
const getLiveStageValues = (_state: RootState) => readStageDraft().stage;

/**
 * Gets a key value object describing which variables are in use, including by
 * the stage currently being edited but not yet saved (see `variableUsageOf`).
 *
 * The combiner reruns whenever the editor publishes a new draft (that is the
 * feature: a variable referenced only by an unsaved stage must still read as
 * used), but `resultEqualityCheck` hands back the PREVIOUS map reference
 * whenever the recomputed content is unchanged — the common case while typing
 * — so downstream selectors and `useSelector` equality guards keyed on this
 * map's identity stay quiet.
 *
 * @returns a key value object describing which variables are in use
 */
export const getIsUsed = createSelector(
  [getProtocol, getLiveStageValues],
  (protocol, liveValues): IsUsedMap =>
    protocol?.codebook ? variableUsageOf(protocol, liveValues) : {},
  {
    memoizeOptions: { resultEqualityCheck: isUsedMapEquals },
    // No memo on the ARGUMENT. One of this selector's inputs is not in the
    // state it is handed — the stage the editor is holding is published to a
    // beacon, and the editor changes it without dispatching anything — so a
    // cache keyed on the state object would answer a question about the
    // protocol as it stood when that object was made. The inputs are memoised
    // selectors and the result is compared by content, so what this costs is
    // running three cheap reads.
    argsMemoize: (selector) => selector,
  },
);
