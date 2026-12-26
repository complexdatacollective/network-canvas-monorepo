import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  withInterfaceText,
  withSuppliedWording,
} from '@codaco/interview/supplied-wording';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  ProtocolObjectIdSchema,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import { timelineActions } from '~/ducks/middleware/timeline';
import {
  actionCreators,
  setActiveProtocol,
} from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { editProtocol } from '~/protocolBuilder/__tests__/editProtocol';

const makeStore = () =>
  configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

type Store = ReturnType<typeof makeStore>;

const WELCOME_STAGE_ID = ProtocolObjectIdSchema.parse(
  '1f2e3d4c-5b6a-4978-8a6b-5c4d3e2f1a0b',
);

const PERSON = testTypeId('person');
const PERSON_LABEL = ['codebook', 'node', PERSON, 'label'];

const englishProtocol = (): CurrentProtocol =>
  withInterfaceText<CurrentProtocol>({
    name: 'English study',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    assetManifest: {},
    codebook: {
      node: {
        [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
        }),
      },
      edge: {},
      ego: {},
    },
    stages: [
      {
        id: WELCOME_STAGE_ID,
        type: 'Information',
        label: 'Welcome',
        content: { en: '# Hello' },
      },
    ],
  });

const presentOf = (store: Store) => {
  const present = store.getState().activeProtocol.present;
  if (!present) throw new Error('No active protocol');
  return present;
};

const pastLength = (store: Store) =>
  store.getState().activeProtocol.past.length;

const stageContent = (store: Store) => {
  const stage = presentOf(store).stages[0];
  return stage?.type === 'Information' ? stage.content : undefined;
};

describe('protocol language reducers and undo', () => {
  let store: Store;

  beforeEach(() => {
    store = makeStore();
    store.dispatch(setActiveProtocol(englishProtocol()));
  });

  it('changes the language text is recorded as in one undo step', () => {
    const before = pastLength(store);

    editProtocol(store, { type: 'changeLocale', from: 'en', to: 'es' });

    expect(pastLength(store)).toBe(before + 1);
    expect(presentOf(store).localization).toEqual({
      defaultLocale: 'es',
      locales: ['es'],
    });
    expect(stageContent(store)).toEqual({ es: '# Hello' });

    store.dispatch(timelineActions.undo());

    expect(presentOf(store)).toEqual(englishProtocol());
  });

  it('writes none of Network Canvas’s wording for text the researcher reworded, in the same undo step that adds the language', () => {
    const english = presentOf(store);
    const reworded: CurrentProtocol = {
      ...english,
      interfaceText: {
        ...english.interfaceText,
        navigation: {
          ...english.interfaceText?.navigation,
          continue: { en: 'Next' },
        },
      },
    };
    store.dispatch(setActiveProtocol(reworded));
    const before = pastLength(store);

    editProtocol(store, { type: 'addLocales', locales: ['fr'] });

    expect(pastLength(store)).toBe(before + 1);
    expect(presentOf(store).interfaceText?.navigation?.continue).toEqual({
      en: 'Next',
    });
    // The interview shows Network Canvas's French beside the rewording.
    expect(
      withSuppliedWording(presentOf(store)).interfaceText?.navigation?.continue,
    ).toEqual({ en: 'Next', fr: 'Continuer' });

    store.dispatch(timelineActions.undo());

    expect(presentOf(store)).toEqual(reworded);
  });

  it('refuses to change a language into one the protocol already has', () => {
    editProtocol(store, { type: 'addLocales', locales: ['fr'] });
    const present = presentOf(store);
    const before = pastLength(store);

    editProtocol(store, { type: 'changeLocale', from: 'en', to: 'fr' });

    expect(pastLength(store)).toBe(before);
    expect(presentOf(store)).toBe(present);
  });

  it('undoes adding, changing the default and removing one step at a time', () => {
    const english = presentOf(store);

    editProtocol(store, { type: 'addLocales', locales: ['fr', 'de'] });
    const added = presentOf(store);
    expect(added.localization.locales).toEqual(['en', 'fr', 'de']);

    editProtocol(store, { type: 'setDefaultLocale', locale: 'de' });
    const defaulted = presentOf(store);
    expect(defaulted.localization.defaultLocale).toBe('de');

    editProtocol(store, { type: 'removeLocale', locale: 'fr' });
    expect(presentOf(store).localization).toEqual({
      defaultLocale: 'de',
      locales: ['en', 'de'],
    });

    store.dispatch(timelineActions.undo());
    expect(presentOf(store)).toEqual(defaulted);
    store.dispatch(timelineActions.undo());
    expect(presentOf(store)).toEqual(added);
    store.dispatch(timelineActions.undo());
    expect(presentOf(store)).toEqual(english);
  });

  it('removes a language from every string in the same step that undeclares it', () => {
    editProtocol(store, { type: 'addLocales', locales: ['fr'] });
    store.dispatch(
      actionCreators.updateProtocol({
        stages: presentOf(store).stages.map((stage) => ({
          ...stage,
          content: { en: '# Hello', fr: '# Bonjour' },
        })),
      }),
    );
    const translated = presentOf(store);
    const before = pastLength(store);

    editProtocol(store, { type: 'removeLocale', locale: 'fr' });

    expect(pastLength(store)).toBe(before + 1);
    expect(stageContent(store)).toEqual({ en: '# Hello' });

    store.dispatch(timelineActions.undo());

    expect(presentOf(store)).toEqual(translated);
  });

  it.each<[string, ProtocolOperation]>([
    ['a new name', { type: 'setDetails', name: 'Renamed' }],
    ['a new description', { type: 'setDetails', description: 'About' }],
    ['a new language', { type: 'addLocales', locales: ['fr', 'de'] }],
    ['protocol review', { type: 'enableProtocolReview' }],
  ])(
    'records %s as one step, and nothing when it is repeated',
    (_name, operation) => {
      const original = presentOf(store);
      const before = pastLength(store);

      editProtocol(store, operation);
      expect(pastLength(store)).toBe(before + 1);
      const present = presentOf(store);
      editProtocol(store, operation);
      expect(pastLength(store)).toBe(before + 1);
      expect(presentOf(store)).toBe(present);

      store.dispatch(timelineActions.undo());
      expect(presentOf(store)).toEqual(original);
    },
  );

  it('records nothing for a refused operation', () => {
    const before = pastLength(store);
    const present = presentOf(store);

    editProtocol(store, { type: 'removeLocale', locale: 'fr' });
    editProtocol(store, { type: 'addLocales', locales: ['und'] });
    editProtocol(store, { type: 'changeLocale', from: 'en', to: 'und' });
    editProtocol(store, { type: 'changeLocale', from: 'fr', to: 'de' });
    editProtocol(store, { type: 'addLocales', locales: ['not a tag'] });
    editProtocol(store, { type: 'setDefaultLocale', locale: 'de' });

    expect(pastLength(store)).toBe(before);
    expect(presentOf(store)).toBe(present);
  });

  it('replaces every translation of a text in one undo step that redo replays', () => {
    editProtocol(store, { type: 'addLocales', locales: ['fr'] });
    const untranslated = presentOf(store);
    const before = pastLength(store);

    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 0, 'content'],
          value: { en: 'Hello', fr: 'Bonjour' },
        },
      ],
    });

    expect(pastLength(store)).toBe(before + 1);
    expect(stageContent(store)).toEqual({ en: 'Hello', fr: 'Bonjour' });
    const translated = presentOf(store);

    store.dispatch(timelineActions.undo());
    expect(presentOf(store)).toEqual(untranslated);

    store.dispatch(timelineActions.redo());
    expect(presentOf(store)).toEqual(translated);
  });

  it('sets several texts in one undo step', () => {
    editProtocol(store, { type: 'addLocales', locales: ['fr'] });
    const untranslated = presentOf(store);
    const before = pastLength(store);

    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: PERSON_LABEL,
          value: { en: 'Someone', fr: 'Quelqu’un' },
        },
        {
          path: ['stages', 0, 'content'],
          value: { en: '# Hi', fr: '# Salut' },
        },
      ],
    });

    expect(pastLength(store)).toBe(before + 1);
    expect(presentOf(store).stages[0]).toMatchObject({
      content: { en: '# Hi', fr: '# Salut' },
    });
    expect(presentOf(store).codebook.node?.[PERSON]?.label).toEqual({
      en: 'Someone',
      fr: 'Quelqu’un',
    });

    store.dispatch(timelineActions.undo());
    expect(presentOf(store)).toEqual(untranslated);
  });

  it('sets none of the texts when one of them is refused', () => {
    editProtocol(store, { type: 'addLocales', locales: ['fr'] });
    const before = pastLength(store);
    const present = presentOf(store);

    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 0, 'content'],
          value: { en: 'Hello', fr: 'Bonjour' },
        },
        { path: PERSON_LABEL, value: { en: 'Hi', fr: '  ' } },
      ],
    });

    expect(pastLength(store)).toBe(before);
    expect(presentOf(store)).toBe(present);
  });

  it('records nothing for a refused set of translations', () => {
    editProtocol(store, { type: 'addLocales', locales: ['fr'] });
    const before = pastLength(store);
    const present = presentOf(store);

    // Not a participant-facing text.
    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [{ path: ['stages', 0, 'nonexistent'], value: { en: 'Hello' } }],
    });
    // A language the protocol does not declare.
    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 0, 'content'],
          value: { en: 'Welcome', de: 'Willkommen' },
        },
      ],
    });
    // Nothing participants would see.
    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        { path: ['stages', 0, 'content'], value: { en: '  ', fr: '' } },
      ],
    });
    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [{ path: ['stages', 0, 'content'], value: {} }],
    });
    // One language with nothing to show beside one that has text: the schema
    // refuses any blank translation, and the interview would read it as an
    // exact translation rather than fall back.
    for (const blank of ['   ', '\u200B']) {
      editProtocol(store, {
        type: 'setLocalizedStrings',
        updates: [
          {
            path: ['stages', 0, 'content'],
            value: { en: 'Welcome', fr: blank },
          },
        ],
      });
    }

    expect(pastLength(store)).toBe(before);
    expect(presentOf(store)).toBe(present);
  });
});
