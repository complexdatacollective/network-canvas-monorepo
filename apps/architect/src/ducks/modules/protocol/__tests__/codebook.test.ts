import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  asEntityAttributeReference,
  type Codebook,
  type CurrentProtocol,
  type Variable,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';
import { developmentProtocol } from '~/templates/development-protocol';

import reducer, { deleteLayout, deleteTypeAsync, test } from '../codebook';

const PERSON = testTypeId('person');
const AGE = 'c5fee926-855d-4419-b5bb-54e89010cea6';

const ageVariable = {
  name: 'age',
  type: 'number',
  component: 'Number',
  validation: { maxValue: 99 },
} as unknown as Variable;

const codebookWith = (variable: Variable): Codebook =>
  ({
    node: { [PERSON]: { name: 'person', variables: { [AGE]: variable } } },
    edge: {},
  }) as unknown as Codebook;

const getAge = (state: Codebook) =>
  (state.node![PERSON]!.variables as Record<string, Variable>)[
    AGE
  ] as unknown as Record<string, unknown> | undefined;

describe('codebook.updateVariable', () => {
  it('preserves properties the caller does not claim', () => {
    const next = reducer(
      codebookWith(ageVariable),
      test.updateVariable({
        variable: AGE,
        configuration: { validation: { maxValue: 120 } } as Partial<Variable>,
        replaceProperties: ['options', 'validation'],
      }),
    );

    expect(getAge(next)).toEqual({
      name: 'age',
      type: 'number',
      component: 'Number',
      validation: { maxValue: 120 },
    });
  });

  it('deletes a claimed property when the payload omits it', () => {
    const next = reducer(
      codebookWith(ageVariable),
      test.updateVariable({
        variable: AGE,
        configuration: {},
        replaceProperties: ['validation'],
      }),
    );

    expect(getAge(next)).not.toHaveProperty('validation');
    expect(getAge(next)).toMatchObject({ name: 'age', component: 'Number' });
  });

  it('does not delete an unclaimed property when the payload omits it', () => {
    const next = reducer(
      codebookWith(ageVariable),
      test.updateVariable({
        variable: AGE,
        configuration: {},
        replaceProperties: ['options'],
      }),
    );

    expect(getAge(next)).toEqual(ageVariable);
  });

  it('keeps component when a composer-style edit claims only options and validation', () => {
    const next = reducer(
      codebookWith(ageVariable),
      test.updateVariable({
        variable: AGE,
        configuration: {} as Partial<Variable>,
        replaceProperties: ['options', 'validation'],
      }),
    );

    expect(getAge(next)!.component).toBe('Number');
  });

  it('keeps readOnly and encrypted through a form-field edit', () => {
    const guarded = {
      ...ageVariable,
      encrypted: true,
      readOnly: true,
    } as unknown as Variable;

    const next = reducer(
      codebookWith(guarded),
      test.updateVariable({
        variable: AGE,
        configuration: {
          component: 'Number',
          type: 'number',
        } as Partial<Variable>,
        replaceProperties: ['options', 'parameters', 'component', 'validation'],
      }),
    );

    expect(getAge(next)).toMatchObject({ encrypted: true, readOnly: true });
  });

  it('defaults to a pure merge when no properties are claimed', () => {
    const next = reducer(
      codebookWith(ageVariable),
      test.updateVariable({
        variable: AGE,
        configuration: { name: 'age_years' } as Partial<Variable>,
      }),
    );

    expect(getAge(next)).toEqual({ ...ageVariable, name: 'age_years' });
  });

  it('ignores an update for a variable that is not in the codebook', () => {
    const state = codebookWith(ageVariable);
    const next = reducer(
      state,
      test.updateVariable({
        variable: 'not-a-real-uuid',
        configuration: { name: 'nope' } as Partial<Variable>,
      }),
    );

    expect(next).toEqual(state);
  });
});

describe('deleteTypeAsync', () => {
  it('deleteTypeAsync refuses a node type that a Composer node entry names', async () => {
    const SPARE = testTypeId('spare');
    const SPARE_NAME = testVariableId('spare_name');
    const base = structuredClone(developmentProtocol);
    const [layoutId] = Object.keys(base.codebook.layouts ?? {});
    const protocol: CurrentProtocol = {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          [SPARE]: {
            name: 'Spare',
            color: 'node-color-seq-1',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'circle' },
            variables: { [SPARE_NAME]: { name: 'name', type: 'text' } },
          },
        },
      },
      stages: [
        {
          id: testId('composer'),
          type: 'NetworkComposer',
          label: 'Network',
          layout: layoutId ?? '',
          background: { concentricCircles: 4 },
          nodes: [
            {
              id: testId('spare-entry'),
              subject: { entity: 'node', type: SPARE },
              label: { 'en-US': 'Add a spare' },
              quickAdd: asEntityAttributeReference(SPARE_NAME),
            },
          ],
        },
      ],
    };
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    store.dispatch(protocolActions.setActiveProtocol(protocol));

    await expect(
      store.dispatch(deleteTypeAsync({ entity: 'node', type: SPARE })).unwrap(),
    ).rejects.toThrow(/in use/i);
    expect(getProtocol(store.getState())?.codebook.node?.[SPARE]).toBeDefined();
  });
});

describe('codebook.deleteLayout', () => {
  const MAP = testVariableId('map');
  const SPOT = testVariableId('spot');
  const PLACE = testTypeId('place');
  const nodeType = (
    name: string,
    rosterLayoutNames?: Record<string, string>,
  ): NonNullable<Codebook['node']>[string] => ({
    name,
    color: 'node-color-seq-1',
    ...defaultNodeLabel(englishNodeLabelWording()),
    shape: { default: 'circle' },
    ...(rosterLayoutNames === undefined ? {} : { rosterLayoutNames }),
  });

  it('removes the roster names that node types give the layout', () => {
    const next = reducer(
      {
        node: {
          [PERSON]: nodeType('Person', { Position: MAP }),
          [PLACE]: nodeType('Place', { Position: MAP, Spot: SPOT }),
        },
        layouts: { [MAP]: { name: 'map' }, [SPOT]: { name: 'spot' } },
      },
      deleteLayout({ layoutId: MAP }),
    );

    expect(next).toEqual({
      node: {
        [PERSON]: nodeType('Person'),
        [PLACE]: nodeType('Place', { Spot: SPOT }),
      },
      layouts: { [SPOT]: { name: 'spot' } },
    });
  });
});
