import { afterEach, describe, expect, it } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  dynamicValueNameFor,
  type Stage,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  closeStageDraft,
  publishStageDraft,
} from '~/components/StageEditor/stageDraftBeacon';
import type { RootState } from '~/ducks/modules/root';

import { getIsUsed } from '../isUsed';

/**
 * The stage an editor is holding, as its chrome publishes it.
 *
 * The unsaved stage is no longer Redux state — it lives in the package's form
 * store and reaches everything else through the beacon — so a test about "a
 * variable only the unsaved stage names" says so the way the editor does.
 */
const openStageDraft = (fields: Record<string, unknown>) => {
  publishStageDraft({
    stage: {
      id: 'stage-1',
      type: 'Information',
      ...fields,
    } as unknown as Stage,
    unsaved: true,
    editing: true,
  });
};

const PERSON = testTypeId('person');
const variable1 = testVariableId('v1');
const variable2 = testVariableId('v2');
const variable3 = testVariableId('v3');
const variable4 = testVariableId('v4');
const variable5 = testVariableId('v5');
const variable6 = testVariableId('v6');
const variable7 = testVariableId('v7');
const variable8 = testVariableId('v8');

const personType = {
  name: 'Person',
  color: 'node-color-seq-1' as const,
  variables: {
    [variable1]: { name: 'v1', type: 'text' as const },
    [variable2]: { name: 'v2', type: 'text' as const },
    [variable3]: { name: 'v3', type: 'text' as const },
    [variable4]: { name: 'v4', type: 'text' as const },
  },
};

const mockCodebookWithoutUse = {
  ego: {
    variables: {
      [variable5]: { name: 'v5', type: 'text' as const },
      [variable6]: { name: 'v6', type: 'text' as const },
    },
  },
  node: {
    [PERSON]: personType,
  },
  edge: {
    [testTypeId('friendship')]: {
      name: 'Friendship',
      color: 'edge-color-seq-1' as const,
      variables: {
        [variable7]: { name: 'v7', type: 'text' as const },
        [variable8]: { name: 'v8', type: 'text' as const },
      },
    },
  },
};

const mockProtocolWithoutUse = {
  present: {
    schemaVersion: 9,
    name: 'test-protocol',
    codebook: mockCodebookWithoutUse,
    stages: [],
  },
};

const mockStateWithoutUse = {
  activeProtocol: mockProtocolWithoutUse,
};

afterEach(() => {
  closeStageDraft();
});

const asState = (state: typeof mockStateWithoutUse | Record<string, unknown>) =>
  state as unknown as RootState;

describe('getIsUsed', () => {
  it('returns false when a variable is not present', () => {
    const result = getIsUsed(asState(mockStateWithoutUse));

    expect(result).toEqual({
      [variable1]: false,
      [variable2]: false,
      [variable3]: false,
      [variable4]: false,
      [variable5]: false,
      [variable6]: false,
      [variable7]: false,
      [variable8]: false,
    });
  });

  it('lists only the variables of the node, edge and ego definitions, never a layout', () => {
    const layoutId = testVariableId('seating layout');
    const result = getIsUsed(
      asState({
        activeProtocol: {
          present: {
            ...mockProtocolWithoutUse.present,
            codebook: {
              ...mockCodebookWithoutUse,
              layouts: { [layoutId]: { name: 'seating' } },
            },
          },
        },
      }),
    );

    expect(Object.keys(result).toSorted()).toEqual(
      [
        variable1,
        variable2,
        variable3,
        variable4,
        variable5,
        variable6,
        variable7,
        variable8,
      ].toSorted(),
    );
    expect(result).not.toHaveProperty(layoutId);
  });

  it('returns true when a variable is present at known paths in the protocol', () => {
    // Uses AlterForm stage (form.fields[].variable) and OrdinalBin stage (prompts[].variable).
    // Stages must be schema-valid so collectEntityAttributeReferences can extract references.
    const stateWithProtocolUse = {
      ...mockStateWithoutUse,
      activeProtocol: {
        ...mockProtocolWithoutUse,
        present: {
          ...mockProtocolWithoutUse.present,
          stages: [
            {
              id: 's1',
              label: 'AlterForm stage',
              type: 'AlterForm',
              subject: { entity: 'node', types: [PERSON] },
              form: {
                fields: [
                  { id: 'field-1', variable: variable1, prompt: 'prompt 1' },
                  { id: 'field-2', variable: variable2, prompt: 'prompt 2' },
                ],
              },
            },
            {
              id: 's2',
              label: 'OrdinalBin stage',
              type: 'OrdinalBin',
              subject: { entity: 'node', types: [PERSON] },
              prompts: [{ id: 'p1', text: 'choose', variable: variable3 }],
            },
          ],
        },
      },
    };

    const result = getIsUsed(asState(stateWithProtocolUse));

    expect(result).toEqual({
      [variable1]: true,
      [variable2]: true,
      [variable3]: true,
      [variable4]: false,
      [variable5]: false,
      [variable6]: false,
      [variable7]: false,
      [variable8]: false,
    });
  });

  describe('the unsaved stage draft', () => {
    it('returns true for variables referenced by the live stage values', () => {
      openStageDraft({ [variable2]: 'foo', thing: { foo: variable3 } });

      const result = getIsUsed(asState(mockStateWithoutUse));

      expect(result).toEqual({
        [variable1]: false,
        [variable2]: true,
        [variable3]: true,
        [variable4]: false,
        [variable5]: false,
        [variable6]: false,
        [variable7]: false,
        [variable8]: false,
      });
    });
  });

  it('returns true for a variable only the live stage’s piped text shows', () => {
    // Text names the attribute inside a longer name, with its id's hyphens
    // written as underscores, which a search for the id cannot find.
    const you = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: variable5,
    });
    openStageDraft({
      title: { en: `Welcome, {${you}}` },
      prompts: [
        { text: { fr: `Bienvenue {${you}, select, missing {} other {}}` } },
      ],
    });

    const result = getIsUsed(asState(mockStateWithoutUse));

    expect(result[variable5]).toBe(true);
    expect(result[variable6]).toBe(false);
  });

  it('returns true for a variable that only the live stage’s function reads', () => {
    // A function names the attribute that it reads as a value name on its
    // own, outside any text, so neither the id nor a text search finds it.
    openStageDraft({
      functions: {
        [testVariableId('function')]: {
          function: 'initials',
          from: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'ego',
              variableId: variable5,
            }),
          },
        },
      },
    });

    const result = getIsUsed(asState(mockStateWithoutUse));

    expect(result[variable5]).toBe(true);
    expect(result[variable6]).toBe(false);
  });

  describe('a node type’s label and dynamic attributes', () => {
    const INITIALS = testVariableId('initials');
    const stateWithPerson = (person: Record<string, unknown>) =>
      asState({
        activeProtocol: {
          present: {
            ...mockProtocolWithoutUse.present,
            localization: { defaultLocale: 'en', locales: ['en'] },
            codebook: {
              ...mockCodebookWithoutUse,
              node: { [PERSON]: { ...personType, ...person } },
            },
          },
        },
      });
    const shown = (variableId: string) =>
      dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });

    it('counts the attributes that a custom label shows, and those that a dynamic attribute reads through a function', () => {
      const result = getIsUsed(
        stateWithPerson({
          label: { en: `{${shown(variable1)}}` },
          functions: {
            [INITIALS]: {
              function: 'initials',
              from: { value: shown(variable2) },
            },
          },
          dynamicAttributes: {
            [testVariableId('initials attribute')]: {
              name: 'Initials',
              type: 'text',
              value: {
                value: dynamicValueNameFor({ kind: 'function', id: INITIALS }),
              },
            },
          },
        }),
      );

      expect(result[variable1]).toBe(true);
      expect(result[variable2]).toBe(true);
      expect(result[variable3]).toBe(false);
    });

    it('counts no attribute for the starting label', () => {
      const result = getIsUsed(
        stateWithPerson(defaultNodeLabel(englishNodeLabelWording())),
      );

      expect(Object.values(result).some(Boolean)).toBe(false);
    });
  });

  it('checks codebook for variable validation use', () => {
    // variable1 has sameAs: variable2, so variable2 should be detected as used.
    // The variable must have a type field for the schema to validate it.
    const stateWithCodebookUse = {
      ...mockStateWithoutUse,
      activeProtocol: {
        ...mockProtocolWithoutUse,
        present: {
          ...mockProtocolWithoutUse.present,
          codebook: {
            ...mockCodebookWithoutUse,
            node: {
              ...mockCodebookWithoutUse.node,
              [PERSON]: {
                ...personType,
                variables: {
                  ...personType.variables,
                  [variable1]: {
                    name: 'v1',
                    type: 'number' as const,
                    validation: {
                      sameAs: variable2,
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    const result = getIsUsed(asState(stateWithCodebookUse));

    expect(result).toEqual({
      [variable1]: false,
      [variable2]: true,
      [variable3]: false,
      [variable4]: false,
      [variable5]: false,
      [variable6]: false,
      [variable7]: false,
      [variable8]: false,
    });
  });

  // `getIsUsed` recomputes every time the editor publishes a new draft (that
  // reactivity is the feature), but its `resultEqualityCheck` must hand back
  // the SAME map reference when the recomputed content is unchanged — the
  // common case while typing — so that selectors composed on it (variable
  // options) and `useSelector` guards keyed on its identity stay quiet.
  describe('reference identity across published drafts', () => {
    it('returns the identical map when only the published draft identity changes', () => {
      openStageDraft({ draftText: 'typing' });
      const first = getIsUsed(asState(mockStateWithoutUse));
      // The same document, published again: a keystroke that changed nothing
      // about which variables are named.
      openStageDraft({ draftText: 'typing' });

      expect(getIsUsed(asState(mockStateWithoutUse))).toBe(first);
    });

    it('returns a new map when a published draft changes which variables are used', () => {
      openStageDraft({ draftText: 'typing' });
      const beforeResult = getIsUsed(asState(mockStateWithoutUse));
      openStageDraft({ someField: variable1 });
      const afterResult = getIsUsed(asState(mockStateWithoutUse));

      expect(afterResult).not.toBe(beforeResult);
      expect(beforeResult[variable1]).toBe(false);
      expect(afterResult[variable1]).toBe(true);
    });
  });
});
