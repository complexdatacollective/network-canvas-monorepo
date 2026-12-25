import { createSelector } from '@reduxjs/toolkit';

import {
  createInterviewReads,
  type InterviewReads,
} from '@codaco/network-query';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import { getCodebook } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { interviewDate } from '../utils/interviewDate';

const NO_NETWORK: NcNetwork = {
  ego: { [entityPrimaryKeyProperty]: '', [entityAttributesProperty]: {} },
  nodes: [],
  edges: [],
};

const getWholeNetwork = (state: RootState): NcNetwork =>
  state.session.network ?? NO_NETWORK;

/**
 * Today's date as everything on screen reads it (text, node labels, rules and
 * functions): the date on which a finished interview finished, and otherwise
 * the date that was read when the participant was about to reach the stage on
 * screen. It never changes while a stage is shown.
 */
export const getInterviewDate = (state: RootState): string =>
  state.session.finishTime
    ? interviewDate(state.session.finishTime)
    : state.ui.stageDate;

/**
 * Today's date as the route reads it: `getInterviewDate`, but for an
 * interview that has not finished the date at the latest navigation
 * (`dateRead`), which the stage being left does not show.
 */
const getRouteDate = (state: RootState): string =>
  state.session.finishTime
    ? interviewDate(state.session.finishTime)
    : state.ui.today;

/**
 * What every rule on a stage reads of the interview: one object for each state
 * of the network, the codebook and the date, so that a value that many rules
 * read is worked out once.
 */
export const getInterviewReads: (state: RootState) => InterviewReads =
  createSelector(
    [getWholeNetwork, getCodebook, getInterviewDate],
    (network, codebook, today) =>
      createInterviewReads({ network, codebook, today }),
  );

/**
 * What skip logic reads of the interview when the participant is about to
 * reach a stage. The same object as `getInterviewReads` unless the date has
 * changed since the stage on screen was reached.
 */
export const getRouteReads: (state: RootState) => InterviewReads =
  createSelector([getInterviewReads, getRouteDate], (reads, today) =>
    reads.today === today
      ? reads
      : createInterviewReads({
          network: reads.network,
          codebook: reads.codebook,
          today,
        }),
  );
