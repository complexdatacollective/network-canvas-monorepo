import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import { familyPedigreeWordingIn } from '@codaco/interview/supplied-wording';
import {
  getInvalidSkipDestinationReferences,
  getSkipDestinationDependentStages,
  isLastFinishStage,
} from '@codaco/protocol-builder-core/stages/stageGuards';
import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { ProtocolObjectIdSchema } from '@codaco/protocol-validation';
import type {
  LocalizedString,
  NodeDefinition,
  Stage,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import createTimeline from '~/ducks/middleware/timeline';
import type { AppDispatch } from '~/ducks/store';

import activeProtocol, { setActiveProtocol } from '../../activeProtocol';
import { commitStage } from '../commitStage';
import reducer, { actionCreators, test } from '../stages';

const SECOND_FINISH_ID = ProtocolObjectIdSchema.parse(
  '70c1e030-aad3-406c-8bf0-3b98770712be',
);
const THIRD_FINISH_ID = ProtocolObjectIdSchema.parse(
  '72d778b4-8eee-4007-8b94-9d4ea39a56a6',
);
const FINISH_ID = ProtocolObjectIdSchema.parse(
  'a235a4e1-d840-4869-8949-b82e00894c81',
);
const ANONYMISATION_ID = ProtocolObjectIdSchema.parse(
  'e7fbe3c4-2759-4a36-8604-1a7973f1236f',
);
const ANONYMISATION_COPY_ID = ProtocolObjectIdSchema.parse(
  '0c9d2a9e-6a0e-4a53-9a5e-3f1f0f1f7d52',
);

// The stages below are deliberately partial: the reducers under test read only
// ids, types and references. Typing each label as a LocalizedString keeps them
// comparable to `Stage` for the assertions.
const localized = (text: string): LocalizedString => ({ en: text });

const mockStages = [
  { id: '3', type: 'Information', label: 'Foo' },
  {
    id: '9',
    type: 'NameGenerator',
    label: 'Bar',
    prompts: [
      { id: '7', text: localized('prompt') },
      { id: '3', text: localized('prompt2') },
      { id: '5', text: localized('prompt3') },
    ],
  },
  { id: '5', type: 'OrdinalBin', label: 'Baz' },
] as Stage[];

describe('protocol.stages', () => {
  describe('reducer', () => {
    // Stage creation happens only through the stage editor's save; there is
    // no standalone create action to insert a stage.
    describe('commitStage (create)', () => {
      it('Creates a stage', () => {
        const newStage = {
          id: 'new',
          type: 'Information',
          label: '',
        } as Stage;

        const appendStageToState = reducer(
          mockStages,
          commitStage({
            stageId: null,
            stage: newStage,
          }),
        );
        expect(appendStageToState[3]).toMatchObject({ ...newStage });

        const addStageToExistingState = reducer(
          mockStages,
          commitStage({
            stageId: null,
            stage: newStage,
            index: 1,
          }),
        );
        expect(addStageToExistingState[1]).toMatchObject({ ...newStage });
      });
    });

    // A Name Generator Roster stage, and a panel whose nodes come from a data
    // file, must each have a column mapping, and a mapping with no columns
    // mapped is valid. A save that dropped the empty list would leave the
    // stage without its required mapping.
    describe('commitStage keeps an empty column mapping', () => {
      const roster = {
        id: 'roster',
        type: 'NameGeneratorRoster',
        label: 'Roster',
        dataSource: 'roster-file',
        columnMapping: [],
      } as unknown as Stage;
      const nameGenerator = {
        id: 'generator',
        type: 'NameGenerator',
        label: 'Name generator',
        panels: [
          {
            id: 'panel',
            title: localized('People from the file'),
            dataSource: 'roster-file',
            columnMapping: [],
          },
        ],
      } as unknown as Stage;

      it('when a stage is created', () => {
        const created = reducer(
          [],
          commitStage({ stageId: null, stage: roster }),
        );
        expect(created[0]).toHaveProperty('columnMapping', []);

        const withPanel = reducer(
          [],
          commitStage({ stageId: null, stage: nameGenerator }),
        );
        expect(withPanel[0]).toHaveProperty(['panels', 0, 'columnMapping'], []);
      });

      it('when a stage is saved again', () => {
        const saved = reducer(
          [roster, nameGenerator],
          commitStage({ stageId: 'roster', stage: roster }),
        );
        expect(saved[0]).toHaveProperty('columnMapping', []);

        const savedPanel = reducer(
          [roster, nameGenerator],
          commitStage({ stageId: 'generator', stage: nameGenerator }),
        );
        expect(savedPanel[1]).toHaveProperty(
          ['panels', 0, 'columnMapping'],
          [],
        );
      });
    });

    describe('deleteStage', () => {
      it('Deletes the stage with stageId', () => {
        const updatedStages = reducer(mockStages, test.deleteStage('9'));

        expect(updatedStages).toEqual([
          { id: '3', type: 'Information', label: 'Foo' },
          { id: '5', type: 'OrdinalBin', label: 'Baz' },
        ]);
      });
    });

    describe('the finish stage', () => {
      const finish = {
        id: FINISH_ID,
        type: 'FinishSession',
        label: 'Finish',
        mode: 'confirmation',
        content: localized('# All done\n\nThank you.'),
        finishedContent: localized('This interview is finished.'),
        finishLabel: localized('Finish'),
        finishConfirmation: localized('Finish this interview?'),
        finishFailed: localized('The interview could not be finished.'),
        outcome: 'completed',
      } as Stage;
      const withFinish = [...mockStages, finish];
      const ids = (stages: readonly Stage[]) => stages.map(({ id }) => id);

      it('puts a new stage before the finish stage, wherever it was asked to go', () => {
        const newStage = {
          id: 'new',
          type: 'Information',
          label: 'New',
        } as Stage;
        for (const index of [undefined, 3, 4, 10]) {
          expect(
            ids(
              reducer(
                withFinish,
                commitStage({ stageId: null, stage: newStage, index }),
              ),
            ),
          ).toEqual(['3', '9', '5', 'new', FINISH_ID]);
        }
        expect(
          ids(
            reducer(
              withFinish,
              commitStage({ stageId: null, stage: newStage, index: 1 }),
            ),
          ),
        ).toEqual(['3', 'new', '9', '5', FINISH_ID]);
      });

      it('refuses to delete the only finish stage', () => {
        expect(isLastFinishStage(withFinish, FINISH_ID)).toBe(true);
        expect(reducer(withFinish, test.deleteStage(FINISH_ID))).toEqual(
          withFinish,
        );
      });

      it('deletes a finish stage when another one remains', () => {
        const twoFinishes = [
          ...withFinish,
          { ...finish, id: SECOND_FINISH_ID },
        ];
        expect(isLastFinishStage(twoFinishes, FINISH_ID)).toBe(false);
        expect(ids(reducer(twoFinishes, test.deleteStage(FINISH_ID)))).toEqual([
          '3',
          '9',
          '5',
          SECOND_FINISH_ID,
        ]);
      });

      it('refuses a move that would take the finish stage off the end', () => {
        expect(reducer(withFinish, test.moveStage(3, 1))).toEqual(withFinish);
      });

      it('refuses a move that would put a stage after the finish stage', () => {
        expect(reducer(withFinish, test.moveStage(0, 3))).toEqual(withFinish);
      });

      describe('with more than one finish stage', () => {
        const endings = [
          ...withFinish,
          { ...finish, id: SECOND_FINISH_ID },
          { ...finish, id: THIRD_FINISH_ID },
        ];

        it('moves finish stages among themselves', () => {
          expect(ids(reducer(endings, test.moveStage(5, 3)))).toEqual([
            '3',
            '9',
            '5',
            THIRD_FINISH_ID,
            FINISH_ID,
            SECOND_FINISH_ID,
          ]);
          expect(ids(reducer(endings, test.moveStage(3, 5)))).toEqual([
            '3',
            '9',
            '5',
            SECOND_FINISH_ID,
            THIRD_FINISH_ID,
            FINISH_ID,
          ]);
        });

        it('moves no finish stage above the first of them', () => {
          expect(reducer(endings, test.moveStage(5, 2))).toEqual(endings);
          expect(reducer(endings, test.moveStage(4, 0))).toEqual(endings);
        });

        it('moves no other stage among them', () => {
          expect(reducer(endings, test.moveStage(2, 3))).toEqual(endings);
          expect(reducer(endings, test.moveStage(0, 5))).toEqual(endings);
        });
      });

      it('adds another finish stage among the finish stages, or at the end', () => {
        // Where every host puts it (`creationIndex`): never before the first
        // finish stage, and at the end when no place is asked for.
        const added = { ...finish, id: SECOND_FINISH_ID };
        for (const index of [undefined, 4, 10]) {
          expect(
            ids(
              reducer(
                withFinish,
                commitStage({ stageId: null, stage: added, index }),
              ),
            ),
          ).toEqual(['3', '9', '5', FINISH_ID, SECOND_FINISH_ID]);
        }
        for (const index of [0, 2, 3]) {
          expect(
            ids(
              reducer(
                withFinish,
                commitStage({ stageId: null, stage: added, index }),
              ),
            ),
          ).toEqual(['3', '9', '5', SECOND_FINISH_ID, FINISH_ID]);
        }
      });

      it('moves stages around before the finish stage', () => {
        expect(ids(reducer(withFinish, test.moveStage(0, 2)))).toEqual([
          '9',
          '5',
          '3',
          FINISH_ID,
        ]);
      });
    });

    describe('skip destination ordering', () => {
      const stagesWithDestination = [
        {
          id: 'source',
          type: 'Information',
          label: 'Source',
          skipLogic: {
            action: 'SKIP',
            filter: { join: 'AND', rules: [] },
            destination: { type: 'stage', stageId: 'destination' },
          },
        },
        { id: 'middle', type: 'Information', label: 'Middle' },
        {
          id: 'destination',
          type: 'Information',
          label: 'Destination',
        },
      ] as Stage[];

      it('finds stages that depend on a destination', () => {
        expect(
          getSkipDestinationDependentStages(
            stagesWithDestination,
            'destination',
          ).map((stage) => stage.id),
        ).toEqual(['source']);
      });

      it('rejects deleting a referenced destination', () => {
        const updatedStages = reducer(
          stagesWithDestination,
          test.deleteStage('destination'),
        );

        expect(updatedStages).toEqual(stagesWithDestination);
      });

      it('rejects a reorder that moves the destination before its source', () => {
        const updatedStages = reducer(
          stagesWithDestination,
          test.moveStage(2, 0),
        );

        expect(updatedStages).toEqual(stagesWithDestination);
      });

      it('allows a reorder that keeps the destination later than its source', () => {
        const updatedStages = reducer(
          stagesWithDestination,
          test.moveStage(1, 2),
        );

        expect(updatedStages.map((stage) => stage.id)).toEqual([
          'source',
          'destination',
          'middle',
        ]);
      });

      it('reports a missing destination as invalid', () => {
        const [violation] = getInvalidSkipDestinationReferences([
          stagesWithDestination[0] as Stage,
        ]);

        expect(violation?.sourceStage.id).toBe('source');
        expect(violation?.destinationStage).toBeUndefined();
        expect(violation?.destinationStageId).toBe('destination');
      });
    });
  });

  describe('async action creators', () => {
    const createThunkStore = (present: Record<string, unknown>) => {
      const dispatched: { type: string; payload?: unknown }[] = [];
      const recordDispatched = () => (next: (action: unknown) => unknown) => {
        return (action: unknown) => {
          if (action && typeof action === 'object' && 'type' in action) {
            dispatched.push(action as { type: string; payload?: unknown });
          }
          return next(action);
        };
      };

      const store = configureStore({
        reducer: {
          activeProtocol: () => ({ present }),
          stages: reducer,
          codebook: (state = present.codebook ?? {}) => state,
        },
        middleware: (getDefaultMiddleware) =>
          getDefaultMiddleware({ serializableCheck: false }).concat(
            recordDispatched,
          ),
      });

      // This mock store models only a few of the app's slices, so its inferred
      // dispatch type doesn't match the app thunks (pinned to the real
      // RootState). Bridge its dispatch to the real AppDispatch so the tests can
      // dispatch them.
      return {
        store: store as unknown as typeof store & { dispatch: AppDispatch },
        dispatched,
      };
    };

    describe('deleteStageAsync', () => {
      it('blocks deleting a stage used as a skip destination', async () => {
        const present = {
          stages: [
            {
              id: 'source',
              type: 'Information',
              label: 'Source',
              skipLogic: {
                action: 'SKIP',
                filter: { join: 'AND', rules: [] },
                destination: { type: 'stage', stageId: 'destination' },
              },
            },
            {
              id: 'destination',
              type: 'Information',
              label: 'Destination',
            },
          ],
          codebook: { node: {} },
        };
        const { store, dispatched } = createThunkStore(present);

        await store.dispatch(actionCreators.deleteStage('destination'));

        expect(dispatched.some((a) => a.type === 'stages/deleteStage')).toBe(
          false,
        );
      });

      it('blocks deleting a FamilyPedigree referenced by a NarrativePedigree', async () => {
        const present = {
          stages: [
            {
              id: 'fp',
              type: 'FamilyPedigree',
              wording: familyPedigreeWordingIn(),
              label: 'Pedigree',
            },
            {
              id: 'np',
              type: 'NarrativePedigree',
              label: 'Narrative',
              sourceStageId: 'fp',
            },
          ],
          codebook: { node: {} },
        };
        const { store, dispatched } = createThunkStore(present);

        await store.dispatch(actionCreators.deleteStage('fp'));

        expect(dispatched.some((a) => a.type === 'stages/deleteStage')).toBe(
          false,
        );
      });

      it('deletes a FamilyPedigree with no dependents', async () => {
        const present = {
          stages: [{ id: 'fp', type: 'FamilyPedigree', label: 'Pedigree' }],
          codebook: { node: {} },
        };
        const { store, dispatched } = createThunkStore(present);

        await store.dispatch(actionCreators.deleteStage('fp'));

        expect(dispatched.some((a) => a.type === 'stages/deleteStage')).toBe(
          true,
        );
      });

      it('strips encrypted from variables when deleting an Anonymisation stage', async () => {
        const present = {
          stages: [{ id: 'anon', type: 'Anonymisation', label: 'Anon' }],
          codebook: {
            node: {
              [testTypeId('person')]: {
                name: 'Person',
                variables: {
                  [testVariableId('ssn')]: {
                    name: 'ssn',
                    type: 'text',
                    encrypted: true,
                  },
                },
              },
            },
          },
        };
        const { store, dispatched } = createThunkStore(present);

        await store.dispatch(actionCreators.deleteStage('anon'));

        const deleteStageAction = dispatched.find(
          (a) => a.type === 'stages/deleteStage',
        );
        expect(deleteStageAction).toBeDefined();
        expect(
          dispatched.some((a) => a.type === 'PROTOCOL/UPDATE_VARIABLE'),
        ).toBe(false);
        expect(
          dispatched.filter(
            (a) =>
              a.type === 'stages/deleteStage' || a.type.startsWith('codebook/'),
          ),
        ).toHaveLength(1);

        const payload = deleteStageAction?.payload as
          | {
              stageId: string;
              clearEncryptedVariables: boolean;
            }
          | undefined;
        expect(payload).toEqual({
          stageId: 'anon',
          clearEncryptedVariables: true,
        });

        expect(dispatched.some((a) => a.type === 'stages/deleteStage')).toBe(
          true,
        );
      });

      it('keeps the encryption until the last Anonymisation stage is deleted', async () => {
        const typeId = testTypeId('person');
        const variableId = testVariableId('ssn');
        const anonymisation = {
          type: 'Anonymisation' as const,
          label: 'Anon',
          explanationText: localized('Choose a passphrase.'),
        };
        const store = configureStore({
          reducer: { activeProtocol: createTimeline(activeProtocol) },
        });
        // This store has only the slice under test; see `createThunkStore`.
        const dispatch = store.dispatch as unknown as AppDispatch;
        store.dispatch(
          setActiveProtocol({
            name: 'Study',
            schemaVersion: 9,
            localization: { defaultLocale: 'en', locales: ['en'] },
            stages: [
              { ...anonymisation, id: ANONYMISATION_ID },
              { ...anonymisation, id: ANONYMISATION_COPY_ID },
            ],
            codebook: {
              node: {
                [typeId]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
                  name: 'Person',
                  color: 'node-color-seq-1',
                  shape: { default: 'circle' },
                  variables: {
                    [variableId]: {
                      name: 'ssn',
                      type: 'text',
                      encrypted: true,
                    },
                  },
                }),
              },
              edge: {},
              ego: {},
            },
            assetManifest: {},
          }),
        );
        const present = () => store.getState().activeProtocol.present;
        const variable = () =>
          present()?.codebook.node?.[typeId]?.variables?.[variableId];

        await dispatch(actionCreators.deleteStage(ANONYMISATION_ID));
        expect(present()?.stages.map(({ id }) => id)).toEqual([
          ANONYMISATION_COPY_ID,
        ]);
        expect(variable()).toHaveProperty('encrypted', true);

        await dispatch(actionCreators.deleteStage(ANONYMISATION_COPY_ID));
        expect(present()?.stages).toEqual([]);
        expect(variable()).toEqual({ name: 'ssn', type: 'text' });
      });
    });
  });

  describe('sync action creators', () => {
    it('moveStage moves the stage at its first index to its second', () => {
      const moved = reducer(mockStages, actionCreators.moveStage(2, 0));
      expect(moved.map(({ id }) => id)).toEqual(['5', '3', '9']);
    });
  });
});
