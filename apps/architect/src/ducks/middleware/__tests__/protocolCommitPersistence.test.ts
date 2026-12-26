import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  ProtocolValidationError,
  createProtocolObjectId,
  ProtocolObjectIdSchema,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { takeProtocolValidationDialogEvents } from '~/utils/protocolValidationDialogQueue';

const validateProtocol = vi.fn();
const getStoredProtocol = vi.fn();
const putStoredProtocol = vi.fn();

vi.mock('@codaco/protocol-validation', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@codaco/protocol-validation')>();
  return {
    ...actual,
    validateProtocol: (...args: unknown[]) => validateProtocol(...args),
  };
});

vi.mock('~/utils/protocolLibrary', () => ({
  getStoredProtocol: (...args: unknown[]) => getStoredProtocol(...args),
  putStoredProtocol: (...args: unknown[]) => putStoredProtocol(...args),
}));

vi.mock('~/utils/assetDB', () => ({
  assetDb: {
    protocols: {},
    assets: {},
    transaction: (_mode: string, ...rest: unknown[]) =>
      (rest[rest.length - 1] as () => Promise<void>)(),
  },
}));

vi.mock('wouter/use-browser-location', () => ({
  navigate: vi.fn(),
}));

import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import activeProtocol, {
  actionCreators,
  setActiveProtocol,
} from '../../modules/activeProtocol';
import app, {
  setActiveProtocolId,
  setProtocolLockState,
} from '../../modules/app';
import { actionCreators as stageActions } from '../../modules/protocol/stages';
import protocolValidation from '../../modules/protocolValidation';
import type { AppDispatch } from '../../store';
import { protocolLibraryListenerMiddleware } from '../protocolLibraryListener';
import { protocolValidationListenerMiddleware } from '../protocolValidationListener';
import createTimeline, { timelineActions } from '../timeline';

const PERSON = testTypeId('person');
const FIRST = testVariableId('first');
const SECOND = testVariableId('second');

const ANON_STAGE_ID = ProtocolObjectIdSchema.parse(
  'e7fbe3c4-2759-4a36-8604-1a7973f1236f',
);

const makeProtocol = (description?: string): CurrentProtocol => ({
  name: 'Study',
  description,
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {},
});

const reducer = combineReducers({
  app,
  activeProtocol: createTimeline(activeProtocol, {
    exclude: (action) =>
      action.type === 'activeProtocol/updateLastModified' ||
      /\/(pending|fulfilled|rejected)$/.test(action.type) ||
      !/^(activeProtocol|stages|codebook|assetManifest)\//.test(action.type),
  }),
  protocolValidation,
});

const makeStore = () =>
  configureStore({
    reducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false })
        .prepend(protocolValidationListenerMiddleware.middleware)
        .prepend(protocolLibraryListenerMiddleware.middleware),
  });

const waitForEffects = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 25);
  });

const seedValidProtocol = async (
  store: ReturnType<typeof makeStore>,
): Promise<void> => {
  validateProtocol.mockImplementation(async (protocol: CurrentProtocol) => ({
    success: true,
    data: protocol,
  }));
  store.dispatch(setActiveProtocolId('p1'));
  store.dispatch(setActiveProtocol(makeProtocol()));
  await waitForEffects();
  expect(validateProtocol).not.toHaveBeenCalled();
  validateProtocol.mockReset();
  putStoredProtocol.mockClear();
};

describe('validated protocol commit persistence', () => {
  beforeEach(() => {
    takeProtocolValidationDialogEvents();
    getStoredProtocol.mockReset().mockResolvedValue({ id: 'p1' });
    putStoredProtocol.mockReset().mockResolvedValue(undefined);
    validateProtocol.mockReset();
  });

  afterEach(async () => {
    await waitForEffects();
    takeProtocolValidationDialogEvents();
    vi.clearAllMocks();
  });

  it('never writes a commit that fails protocol validation', async () => {
    const store = makeStore();
    await seedValidProtocol(store);

    validateProtocol.mockResolvedValue({
      success: false,
      error: new ProtocolValidationError([
        {
          code: 'custom',
          path: ['description'],
          message: 'Invalid committed description',
        },
      ]),
    });

    store.dispatch(
      actionCreators.updateProtocol({ description: 'invalid committed value' }),
    );
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(putStoredProtocol).not.toHaveBeenCalled();
  });

  it('writes a valid commit without waiting for a debounce timer', async () => {
    const store = makeStore();
    await seedValidProtocol(store);

    validateProtocol.mockImplementation(async (protocol: CurrentProtocol) => ({
      success: true,
      data: protocol,
    }));

    store.dispatch(
      actionCreators.updateProtocol({ description: 'valid committed value' }),
    );
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(putStoredProtocol).toHaveBeenCalledTimes(1);
  });

  // A new protocol in a language Network Canvas supplies no closing text for
  // starts with an empty finish stage. Editing it must still commit and save:
  // only downloading it waits for the text.
  it('writes a commit to a protocol whose finish stage has no text yet', async () => {
    const actual = await vi.importActual<
      typeof import('@codaco/protocol-validation')
    >('@codaco/protocol-validation');
    const store = makeStore();
    const localization = { defaultLocale: 'ja', locales: ['ja'] };
    store.dispatch(setActiveProtocolId('p1'));
    store.dispatch(
      setActiveProtocol({
        ...makeProtocol(),
        localization,
        stages: [
          createDefaultFinishSessionStage({
            id: createProtocolObjectId(),
            localization,
          }),
        ],
      }),
    );
    await waitForEffects();
    putStoredProtocol.mockClear();
    validateProtocol.mockImplementation(actual.validateProtocol);

    store.dispatch(actionCreators.updateProtocol({ description: 'edited' }));
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(putStoredProtocol).toHaveBeenCalledTimes(1);
    expect(takeProtocolValidationDialogEvents()).toEqual([]);
    expect(store.getState().activeProtocol.present?.description).toBe('edited');
  });

  it('fails closed when protocol validation rejects unexpectedly', async () => {
    const store = makeStore();
    await seedValidProtocol(store);

    validateProtocol.mockRejectedValue(new Error('validator crashed'));

    store.dispatch(
      actionCreators.updateProtocol({
        description: 'unvalidated committed value',
      }),
    );
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(putStoredProtocol).not.toHaveBeenCalled();
  });

  it('does not persist accepted commits from a read-only duplicate tab', async () => {
    const store = makeStore();
    await seedValidProtocol(store);
    store.dispatch(setProtocolLockState('open-elsewhere'));

    validateProtocol.mockImplementation(async (protocol: CurrentProtocol) => ({
      success: true,
      data: protocol,
    }));

    store.dispatch(
      actionCreators.updateProtocol({ description: 'duplicate-tab edit' }),
    );
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(putStoredProtocol).not.toHaveBeenCalled();
  });

  it('uses trusted admission as the revert baseline for the first invalid commit', async () => {
    const store = makeStore();
    await seedValidProtocol(store);

    validateProtocol.mockResolvedValue({
      success: false,
      error: new ProtocolValidationError([
        {
          code: 'custom',
          path: ['description'],
          message: 'Invalid committed description',
        },
      ]),
    });

    store.dispatch(
      actionCreators.updateProtocol({ description: 'invalid committed value' }),
    );
    await waitForEffects();

    const [event] = takeProtocolValidationDialogEvents();
    expect(event?.type).toBe('open');
    if (event?.type !== 'open') {
      throw new Error('expected invalid protocol recovery event');
    }

    event.onRevert();

    expect(
      store.getState().activeProtocol.present?.description,
    ).toBeUndefined();
  });

  it('validates every captured commit in FIFO order', async () => {
    const store = makeStore();
    await seedValidProtocol(store);

    let resolveFirst:
      | ((result: { success: true; data: CurrentProtocol }) => void)
      | undefined;
    validateProtocol
      .mockImplementationOnce(
        (_protocol: CurrentProtocol) =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementation(async (protocol: CurrentProtocol) => ({
        success: true,
        data: protocol,
      }));

    store.dispatch(actionCreators.updateProtocol({ description: 'first' }));
    store.dispatch(actionCreators.updateProtocol({ description: 'second' }));
    await Promise.resolve();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(validateProtocol.mock.calls[0]?.[0]).toMatchObject({
      description: 'first',
    });

    resolveFirst?.({
      success: true,
      data: validateProtocol.mock.calls[0]?.[0] as CurrentProtocol,
    });
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(2);
    expect(validateProtocol.mock.calls[1]?.[0]).toMatchObject({
      description: 'second',
    });
  });

  it('validates and persists an Anonymisation deletion as one atomic commit', async () => {
    const store = makeStore();
    const protocol = makeProtocol();
    protocol.stages = [
      {
        id: ANON_STAGE_ID,
        type: 'Anonymisation',
        label: 'Anonymisation',
        explanationText: { en: '# Privacy\n\nChoose a passphrase.' },
      },
    ];
    protocol.codebook = {
      node: {
        [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [FIRST]: {
              name: 'first',
              type: 'text',
              encrypted: true,
            },
            [SECOND]: {
              name: 'second',
              type: 'text',
              encrypted: true,
            },
          },
        }),
      },
      edge: {},
      ego: {},
    };
    validateProtocol.mockImplementation(async (candidate: CurrentProtocol) => ({
      success: true,
      data: candidate,
    }));
    store.dispatch(setActiveProtocolId('p1'));
    store.dispatch(setActiveProtocol(protocol));
    validateProtocol.mockClear();
    putStoredProtocol.mockClear();

    await (store.dispatch as unknown as AppDispatch)(
      stageActions.deleteStage(ANON_STAGE_ID),
    );
    await waitForEffects();

    expect(validateProtocol).toHaveBeenCalledTimes(1);
    expect(putStoredProtocol).toHaveBeenCalledTimes(1);
    const persisted = putStoredProtocol.mock.calls[0]?.[0]
      ?.protocol as CurrentProtocol;
    expect(persisted.stages).toEqual([]);
    expect(
      persisted.codebook.node?.[PERSON]?.variables?.[FIRST],
    ).not.toHaveProperty('encrypted');
    expect(
      persisted.codebook.node?.[PERSON]?.variables?.[SECOND],
    ).not.toHaveProperty('encrypted');
    expect(store.getState().activeProtocol.timeline).toHaveLength(2);

    store.dispatch(timelineActions.undo());
    expect(store.getState().activeProtocol.present?.stages).toEqual(
      protocol.stages,
    );
    expect(
      store.getState().activeProtocol.present?.codebook.node?.[PERSON]
        ?.variables?.[FIRST],
    ).toHaveProperty('encrypted', true);
    expect(
      store.getState().activeProtocol.present?.codebook.node?.[PERSON]
        ?.variables?.[SECOND],
    ).toHaveProperty('encrypted', true);
  });

  it('return-to-start clears the invalid buffer and active library id', async () => {
    const store = makeStore();
    await seedValidProtocol(store);
    validateProtocol.mockRejectedValue(new Error('validator crashed'));

    store.dispatch(
      actionCreators.updateProtocol({
        description: 'unvalidated committed value',
      }),
    );
    await waitForEffects();

    const [event] = takeProtocolValidationDialogEvents();
    expect(event?.type).toBe('open');
    if (event?.type !== 'open') {
      throw new Error('expected invalid protocol recovery event');
    }

    event.onReturnToStart();

    expect(store.getState().activeProtocol.present).toBeNull();
    expect(store.getState().activeProtocol.past).toEqual([]);
    expect(store.getState().activeProtocol.future).toEqual([]);
    expect(store.getState().app.activeProtocolId).toBeNull();
  });

  it('ignores stale validation failure after a different protocol opens', async () => {
    const store = makeStore();
    await seedValidProtocol(store);

    let resolveValidation:
      | ((result: { success: false; error: ProtocolValidationError }) => void)
      | undefined;
    validateProtocol.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveValidation = resolve;
        }),
    );

    store.dispatch(
      actionCreators.updateProtocol({
        description: 'pending first protocol edit',
      }),
    );
    await Promise.resolve();

    store.dispatch(setActiveProtocolId('p2'));
    store.dispatch(setActiveProtocol(makeProtocol('second protocol')));
    resolveValidation?.({
      success: false,
      error: new ProtocolValidationError([
        {
          code: 'custom',
          path: ['description'],
          message: 'Stale invalid commit',
        },
      ]),
    });
    await waitForEffects();

    expect(takeProtocolValidationDialogEvents()).toEqual([]);
    expect(store.getState().activeProtocol.present?.description).toBe(
      'second protocol',
    );
  });
});
