import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { StudyContext } from '@codaco/shared-consts';
import { timelineActions } from '~/ducks/middleware/timeline';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { editProtocol } from '~/protocolBuilder/__tests__/editProtocol';
import { getIsProtocolReviewEnabled, getProtocol } from '~/selectors/protocol';

import { studyContextOf } from './protocolReviewStore';

const makeStore = () =>
  configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

const studyContext: StudyContext = {
  synopsis: 'A survey of first-year students.',
  population: 'First-year students',
  administration: 'self_administered',
  researchQuestions: ['How do students find support?'],
};

const protocol = (): CurrentProtocol => ({
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [],
});

describe('the protocol review experiment', () => {
  let store: ReturnType<typeof makeStore>;

  const experiments = () => getProtocol(store.getState())?.experiments;

  beforeEach(() => {
    store = makeStore();
    store.dispatch(setActiveProtocol(protocol()));
  });

  it('is off, with no study details, in a protocol that does not mention it', () => {
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(false);
    expect(studyContextOf(store)).toBeUndefined();
  });

  it('reads as off when no protocol is open', () => {
    const empty = makeStore();
    expect(getIsProtocolReviewEnabled(empty.getState())).toBe(false);
    expect(studyContextOf(empty)).toBeUndefined();
  });

  it('turns on by adding an empty protocolReview, and undo turns it off again', () => {
    editProtocol(store, { type: 'enableProtocolReview' });

    expect(experiments()).toEqual({ protocolReview: {} });
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);
    expect(studyContextOf(store)).toBeUndefined();

    store.dispatch(timelineActions.undo());

    expect(experiments()).toBeUndefined();
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(false);
  });

  it('keeps the study details when turned on a second time', () => {
    editProtocol(store, { type: 'enableProtocolReview' });
    editProtocol(store, { type: 'setReviewStudyContext', studyContext });
    editProtocol(store, { type: 'enableProtocolReview' });

    expect(studyContextOf(store)).toBeDefined();
  });

  it('saves the study details and undo takes them back', () => {
    editProtocol(store, { type: 'enableProtocolReview' });
    editProtocol(store, { type: 'setReviewStudyContext', studyContext });

    expect(studyContextOf(store)).toEqual(studyContext);
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);

    store.dispatch(timelineActions.undo());

    expect(experiments()).toEqual({ protocolReview: {} });
  });

  it('turns off by removing the key and the study details with it, leaving no experiments object', () => {
    editProtocol(store, { type: 'enableProtocolReview' });
    editProtocol(store, { type: 'setReviewStudyContext', studyContext });
    editProtocol(store, { type: 'disableProtocolReview' });

    expect(getIsProtocolReviewEnabled(store.getState())).toBe(false);
    expect(studyContextOf(store)).toBeUndefined();
    expect(getProtocol(store.getState())).not.toHaveProperty('experiments');

    store.dispatch(timelineActions.undo());

    expect(studyContextOf(store)).toEqual(studyContext);
  });

  it('keeps other experiments when turning the review on and off', () => {
    store.dispatch(
      setActiveProtocol({
        ...protocol(),
        // An experiment this build does not know, as a newer one might add.
        experiments: { other: true } as CurrentProtocol['experiments'],
      }),
    );

    editProtocol(store, { type: 'enableProtocolReview' });
    expect(experiments()).toEqual({ other: true, protocolReview: {} });

    editProtocol(store, { type: 'disableProtocolReview' });
    expect(experiments()).toEqual({ other: true });
  });

  it('reads a protocol whose review holds a different shape as on, without study details, and lets it be overwritten', () => {
    store.dispatch(
      setActiveProtocol({
        ...protocol(),
        experiments: { protocolReview: { studyContext: { questions: 'x' } } },
      }),
    );

    expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);
    expect(studyContextOf(store)).toBeUndefined();

    editProtocol(store, { type: 'setReviewStudyContext', studyContext });

    expect(studyContextOf(store)).toEqual(studyContext);
  });

  it('keeps content already under the key when the review is enabled again', () => {
    store.dispatch(
      setActiveProtocol({
        ...protocol(),
        experiments: { protocolReview: { somethingElse: [1] } },
      }),
    );
    editProtocol(store, { type: 'enableProtocolReview' });

    expect(experiments()).toEqual({ protocolReview: { somethingElse: [1] } });
  });
});
