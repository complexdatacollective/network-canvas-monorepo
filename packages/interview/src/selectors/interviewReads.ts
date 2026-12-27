import { createSelector } from '@reduxjs/toolkit';

import {
  createInterviewReads,
  type InterviewReads,
  type InterviewValues,
} from '@codaco/network-query';
import { resolveProtocolLocale } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import {
  getCodebook,
  getProtocolLocalization,
} from '../store/modules/protocol';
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
 * The language that the interview shows, chosen as `ProtocolLocalizationProvider`
 * chooses it. It changes as soon as the participant chooses another, so rules
 * and the route are then read again.
 */
const getInterviewLanguage: (state: RootState) => string = createSelector(
  [
    (state: RootState) => state.ui.localePreference,
    (state: RootState) => state.ui.requestedLocales,
    getProtocolLocalization,
  ],
  (preference, requested, localization) =>
    resolveProtocolLocale(preference, requested, localization),
);

/** The interview's ID, the protocol's name and the language of the interview. */
export const getInterviewValues: (state: RootState) => InterviewValues =
  createSelector(
    [
      (state: RootState): string | undefined => state.session.id,
      (state: RootState): string | undefined => state.protocol.name,
      getInterviewLanguage,
    ],
    (interviewId, protocolName, interviewLanguage) => ({
      interviewId,
      protocolName,
      interviewLanguage,
    }),
  );

/**
 * What every rule on a stage reads of the interview: one object for each state
 * of the network, the codebook, the interview's own values and the date, so that
 * a value that many rules read is worked out once.
 */
export const getInterviewReads: (state: RootState) => InterviewReads =
  createSelector(
    [getWholeNetwork, getCodebook, getInterviewDate, getInterviewValues],
    (network, codebook, today, interviewValues) =>
      createInterviewReads({ network, codebook, today, interviewValues }),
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
          interviewValues: reads.interviewValues,
        }),
  );
