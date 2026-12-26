import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  DEFAULT_NODE_LABEL,
  defaultNodeLabel,
  defaultNodeLabelWording,
  isEntityTypeId,
  isVariableId,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import {
  createEdgeAsync,
  createTypeAsync,
  createVariableAsync,
  updateTypeAsync,
} from '~/ducks/modules/protocol/codebook';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

const PERSON = testTypeId('person');

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
  assetManifest: {},
  stages: [],
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {},
      }),
    },
    edge: {},
    ego: {},
  },
};

const makeStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  return store;
};

const codebookOf = (store: ReturnType<typeof makeStore>) =>
  getProtocol(store.getState())?.codebook;

// Participants never see a codebook name, so a codebook entry has only its
// name: nothing writes a translated name beside it. A node type's `label` is
// its Label, the text shown on each node of the type. Its id
// is a new UUID.
describe('new codebook entries', () => {
  it('gives a new node type its name and the starting label, in the protocol’s languages', async () => {
    const store = makeStore();

    const { type } = await store
      .dispatch(
        createTypeAsync({
          entity: 'node',
          configuration: {
            name: 'Ami',
            color: 'node-color-seq-2',
            shape: { default: 'circle' },
          },
        }),
      )
      .unwrap();

    expect(isEntityTypeId(type)).toBe(true);
    const created = codebookOf(store)?.node?.[type];
    expect(created?.name).toBe('Ami');
    expect(created).toMatchObject(
      defaultNodeLabel(
        defaultNodeLabelWording(
          SUPPLIED_WORDING,
          protocol.localization.locales,
        ),
      ),
    );
  });

  it('keeps a label that a new node type brings', async () => {
    const store = makeStore();
    const label = { fr: '*Quelqu’un*' };

    const { type } = await store
      .dispatch(
        createTypeAsync({
          entity: 'node',
          configuration: {
            name: 'Ami',
            color: 'node-color-seq-2',
            shape: { default: 'circle' },
            label,
          },
        }),
      )
      .unwrap();

    const created = codebookOf(store)?.node?.[type];
    expect(created?.label).toEqual(label);
    expect(created).not.toHaveProperty('conditions');
  });

  it('gives a new edge type only its name', async () => {
    const store = makeStore();

    const { type } = await store
      .dispatch(createEdgeAsync({ name: 'Connaît' }))
      .unwrap();

    expect(isEntityTypeId(type)).toBe(true);
    const created = codebookOf(store)?.edge?.[type];
    expect(created?.name).toBe('Connaît');
    expect(created).not.toHaveProperty('label');
  });

  it('gives a new variable only its name', async () => {
    const store = makeStore();

    const { variable } = await store
      .dispatch(
        createVariableAsync({
          entity: 'node',
          type: PERSON,
          configuration: { name: 'âge {années}', type: 'number' },
        }),
      )
      .unwrap();

    expect(isVariableId(variable)).toBe(true);
    const created = codebookOf(store)?.node?.[PERSON]?.variables?.[variable];
    expect(created?.name).toBe('âge {années}');
    expect(created).not.toHaveProperty('label');
  });
});

// A write of a type the codebook holds is the whole type, as Studio and a
// stage's save store a section: what it carries is stored as it is, and what
// it leaves out is gone, which is how a save removes the conditions and
// functions that nothing uses any longer (`withoutUnusedTextDefinitions`).
describe('a write of a type the codebook holds', () => {
  const labelledPerson = () => {
    const { conditions, functions } = structuredClone(DEFAULT_NODE_LABEL);
    const { hasName, name } = DEFAULT_NODE_LABEL.argumentNames;
    return {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' as const },
      variables: {},
      label: { fr: `{${hasName}, select, true {{${name}}} other {Quelqu’un}}` },
      conditions,
      functions,
      dynamicAttributes: {
        [testTypeId('greeting')]: {
          name: 'Greeting',
          type: 'number' as const,
          value: { number: 3 },
        },
      },
    };
  };

  it('stores the label, dynamic attributes, conditions and functions that it carries', async () => {
    const store = makeStore();
    const person = labelledPerson();

    await store
      .dispatch(
        updateTypeAsync({
          entity: 'node',
          type: PERSON,
          configuration: { ...person, name: 'Ami' },
        }),
      )
      .unwrap();

    expect(codebookOf(store)?.node?.[PERSON]).toEqual({
      ...person,
      name: 'Ami',
    });
  });

  it('removes the conditions, functions and dynamic attributes that it leaves out', async () => {
    const store = makeStore();
    const { conditions, functions, dynamicAttributes, ...rest } =
      labelledPerson();
    await store
      .dispatch(
        updateTypeAsync({
          entity: 'node',
          type: PERSON,
          configuration: { ...rest, conditions, functions, dynamicAttributes },
        }),
      )
      .unwrap();
    // The Label stops reading the conditions and functions, so the save
    // leaves them out.
    const label = { fr: 'Quelqu’un' };

    await store
      .dispatch(
        updateTypeAsync({
          entity: 'node',
          type: PERSON,
          configuration: { ...rest, label },
        }),
      )
      .unwrap();

    const written = codebookOf(store)?.node?.[PERSON];
    expect(written?.label).toEqual(label);
    expect(written).not.toHaveProperty('conditions');
    expect(written).not.toHaveProperty('functions');
    expect(written).not.toHaveProperty('dynamicAttributes');
  });
});
