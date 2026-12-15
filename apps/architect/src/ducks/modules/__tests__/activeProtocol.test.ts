import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it } from 'vitest';

import { testTypeId } from '@codaco/protocol-builder/testing/testId';
import {
  createProtocolObjectId,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';
import type {
  CurrentProtocol,
  NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import activeProtocolReducer, { actionCreators } from '../activeProtocol';
import { test as stagesTest } from '../protocol/stages';

const PERSON = testTypeId('person');

const ANON_STAGE_ID = ProtocolObjectIdSchema.parse(
  '89f2ab4e-316b-486c-83cc-cdeee9847f3b',
);
const FINISH_STAGE_ID = ProtocolObjectIdSchema.parse(
  'e727bae5-72ab-46f5-8956-2ea25bc96720',
);

const mockProtocol: CurrentProtocol = {
  name: 'Test Protocol',
  description: 'test description',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: {
    node: {},
    edge: {},
    ego: {},
  },
  assetManifest: {},
};

const mockProtocol2: CurrentProtocol = {
  name: 'Test Protocol 2',
  description: 'another description',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'NameGenerator',
      label: { en: 'Test Stage' },
      form: {
        title: { en: 'Test Form' },
        content: { en: '' },
        fields: [],
      },
      subject: {
        entity: 'node',
        types: [PERSON],
      },
      prompts: [
        {
          id: createProtocolObjectId(),
          text: { en: 'Test prompt' },
        },
      ],
    },
  ],
  codebook: {
    node: {
      [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {},
      }),
    },
    edge: {},
    ego: {},
  },
  assetManifest: {},
};

describe('activeProtocol', () => {
  describe('reducer', () => {
    type TestStore = ReturnType<
      typeof configureStore<{
        activeProtocol: ReturnType<typeof activeProtocolReducer>;
      }>
    >;
    let store: TestStore;

    beforeEach(() => {
      store = configureStore({
        reducer: {
          activeProtocol: activeProtocolReducer,
        },
        middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
      }) as TestStore;
    });

    it('should have an empty initial state', () => {
      const state = store.getState().activeProtocol;
      expect(state).toBeNull();
    });

    it('should set active protocol', () => {
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      const state = store.getState().activeProtocol;
      expect(state).toMatchObject(mockProtocol);
    });

    it('should update protocol', () => {
      // Set initial protocol
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      // Update protocol
      const updates = { description: 'updated description' };
      store.dispatch(actionCreators.updateProtocol(updates));

      const state = store.getState().activeProtocol;
      expect(state).not.toBeNull();
      if (!state) return;
      expect(state.description).toBe('updated description');
      expect(state.schemaVersion).toBe(mockProtocol.schemaVersion); // Other fields preserved
    });

    it('should update protocol description', () => {
      // Set initial protocol
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      store.dispatch(
        actionCreators.updateProtocolDescription({
          description: 'Updated Description',
        }),
      );

      const state = store.getState().activeProtocol;
      expect(state).not.toBeNull();
      if (!state) return;
      expect(state.description).toBe('Updated Description');
      expect(state.stages).toEqual(mockProtocol.stages); // Other fields preserved
    });

    it('should clear active protocol', () => {
      // Set initial protocol
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      // Clear protocol
      store.dispatch(actionCreators.clearActiveProtocol());

      const state = store.getState().activeProtocol;
      expect(state).toBeNull();
    });

    it('should handle setActiveProtocol action with metadata', () => {
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      const state = store.getState().activeProtocol;
      expect(state).toMatchObject(mockProtocol);
    });

    it('should handle updateProtocolDescription action', () => {
      // Set initial protocol
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      store.dispatch(
        actionCreators.updateProtocolDescription({
          description: 'Updated Description',
        }),
      );

      const state = store.getState().activeProtocol;
      expect(state).not.toBeNull();
      if (!state) return;
      expect(state.description).toBe('Updated Description');
    });

    it('should handle session reset with clearActiveProtocol', () => {
      // Set initial protocol
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      // Reset session using modern action
      store.dispatch(actionCreators.clearActiveProtocol());

      const state = store.getState().activeProtocol;
      expect(state).toBeNull();
    });
  });

  describe('selectors', () => {
    type TestStore = ReturnType<
      typeof configureStore<{
        activeProtocol: ReturnType<typeof activeProtocolReducer>;
      }>
    >;
    let store: TestStore;

    beforeEach(() => {
      store = configureStore({
        reducer: {
          activeProtocol: activeProtocolReducer,
        },
        middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
      }) as TestStore;
    });

    it('should select null when no active protocol', () => {
      const state = store.getState();
      // getProtocol is bound to the slice, so pass the slice state directly
      const protocol = state.activeProtocol;

      expect(protocol).toBeNull();
    });

    it('should select active protocol', () => {
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      const state = store.getState();
      const protocol = state.activeProtocol;

      expect(protocol).toMatchObject(mockProtocol);
    });

    it('should return false when no active protocol', () => {
      const state = store.getState();
      const hasProtocol =
        state.activeProtocol !== null &&
        Object.keys(state.activeProtocol || {}).length > 0;

      expect(hasProtocol).toBe(false);
    });

    it('should return true when active protocol exists', () => {
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol));

      const state = store.getState();
      const hasProtocol =
        state.activeProtocol !== null &&
        Object.keys(state.activeProtocol || {}).length > 0;

      expect(hasProtocol).toBe(true);
    });

    it('should set protocol and allow assetManifest to be added later', () => {
      // Set a protocol without assetManifest (like loading an old protocol)
      store.dispatch(
        actionCreators.setActiveProtocol({
          localization: { defaultLocale: 'en', locales: ['en'] },
        } as CurrentProtocol),
      );

      const state = store.getState();
      const protocol = state.activeProtocol;

      // Protocol is set (not null)
      expect(protocol).not.toBeNull();
      // assetManifest is undefined initially but will be initialized by sub-reducer when needed
      expect(protocol?.assetManifest).toBeUndefined();
    });
  });

  describe('sub-reducers integration', () => {
    type TestStore = ReturnType<
      typeof configureStore<{
        activeProtocol: ReturnType<typeof activeProtocolReducer>;
      }>
    >;
    let store: TestStore;

    beforeEach(() => {
      store = configureStore({
        reducer: {
          activeProtocol: activeProtocolReducer,
        },
        middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
      }) as TestStore;
    });

    it('should process sub-reducers when protocol data exists', () => {
      // Set protocol with stages and codebook
      store.dispatch(actionCreators.setActiveProtocol(mockProtocol2));

      const state = store.getState().activeProtocol;

      // Verify the protocol was set correctly
      expect(state).not.toBeNull();
      if (!state) return;
      expect(state.description).toBe('another description');
      expect(state.stages).toHaveLength(1);
      expect(state.codebook.node?.[PERSON]).toBeDefined();
    });

    // Network Canvas words the Back button "Back" and the finish button
    // "Finish"; "Onwards" and "Really finish?" are the researcher's own.
    const holdingSuppliedWording = {
      ...mockProtocol,
      stages: [
        {
          id: ANON_STAGE_ID,
          type: 'Anonymisation',
          label: { en: 'Passphrase' },
        },
        {
          id: FINISH_STAGE_ID,
          type: 'FinishSession',
          label: { en: 'Finish' },
          finishLabel: { en: 'Finish' },
          finishConfirmation: { en: 'Really finish?' },
        },
      ],
      interfaceText: {
        navigation: { back: { en: 'Back' }, continue: { en: 'Onwards' } },
        passphrase: { passphraseAccepted: { en: 'Thank you' } },
      },
    } as unknown as CurrentProtocol;

    it('stores a protocol holding only the wording its author changed', () => {
      store.dispatch(actionCreators.setActiveProtocol(holdingSuppliedWording));

      const state = store.getState().activeProtocol;
      expect(state?.interfaceText).toEqual({
        navigation: { continue: { en: 'Onwards' } },
        passphrase: { passphraseAccepted: { en: 'Thank you' } },
      });
      expect(state?.stages[1]).toEqual({
        id: FINISH_STAGE_ID,
        type: 'FinishSession',
        label: { en: 'Finish' },
        finishConfirmation: { en: 'Really finish?' },
      });
    });

    it('drops wording for a shared text once no stage shows it', () => {
      store.dispatch(actionCreators.setActiveProtocol(holdingSuppliedWording));

      // Only a passphrase stage shows the "passphrase accepted" text.
      store.dispatch(stagesTest.deleteStage(ANON_STAGE_ID));

      const state = store.getState().activeProtocol;
      expect(state?.stages.map(({ id }) => id)).toEqual([FINISH_STAGE_ID]);
      expect(state?.interfaceText).toEqual({
        navigation: { continue: { en: 'Onwards' } },
      });
    });

    it('should not process sub-reducers when no protocol data', () => {
      // Try to dispatch an action that would normally be handled by sub-reducers
      store.dispatch(stagesTest.moveStage(0, 1));

      const state = store.getState().activeProtocol;

      // Should remain null since no protocol is set
      expect(state).toBeNull();
    });
  });
});
