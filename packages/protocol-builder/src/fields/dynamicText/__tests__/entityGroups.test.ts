import { describe, expect, it, vi } from 'vitest';

import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { dynamicValueChoices } from '../../../localization/dynamicValueCatalog.ts';
import { enIntl } from '../../../testing/i18n.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import type { FunctionSettingsSource } from '../editorEnvironment.ts';
import {
  entityGroups,
  functionRowValue,
  opensFunctionSettings,
  parseFunctionRow,
} from '../entityGroups.ts';
import { textValueChoices } from '../FunctionPopover.tsx';
import { entitiesInContext } from '../useEditorEnvironment.ts';
import { namingFor } from '../valueNaming.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const EGO_NAME = testVariableId('ego-name');
const NICKNAME = testId('dynamic/nickname');

const NODE_VARIABLES = {
  [NAME]: { name: 'Name', type: 'text' },
  [AGE]: { name: 'Age', type: 'number' },
} as const;
const EGO_VARIABLES = { [EGO_NAME]: { name: 'Name', type: 'text' } } as const;

const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
  ego: { variables: EGO_VARIABLES },
};

/** Text on a form about a Person node, which can show the participant's. */
const sourceAt = (
  roles: readonly DynamicValueRole[] = ['node', 'ego'],
): FunctionSettingsSource => {
  const context: DynamicValueSiteContext = {
    roles: new Set(roles),
    entityTypeOf: (role) => (role === 'ego' ? undefined : PERSON),
    variablesFor: (role) =>
      role === 'ego'
        ? EGO_VARIABLES
        : role === 'edge'
          ? undefined
          : NODE_VARIABLES,
    dynamicAttributesFor: (role) =>
      role === 'node' ? { [NICKNAME]: { name: 'Nickname' } } : undefined,
  };
  return {
    naming: namingFor(enIntl, { context }),
    choices: dynamicValueChoices(context),
    entities: entitiesInContext(context),
    codebook: CODEBOOK,
    readsDynamicAttributes: true,
  };
};

const outline = (groups: ReturnType<typeof entityGroups>) =>
  groups.map((group) => ({
    id: group.id,
    entity: group.entity?.label,
    label: group.label,
    options: group.options.map((option) => option.label),
    action: group.action?.label,
  }));

describe('the groups of the Insert attribute menu', () => {
  it('lists each entity’s Label, attributes, dynamic attributes and functions, then the interview’s, then the functions about no entity', () => {
    expect(
      outline(
        entityGroups(enIntl, sourceAt(), { values: true, functions: true }),
      ),
    ).toEqual([
      {
        id: 'node-label',
        entity: 'Node',
        label: 'Label',
        options: ['Label'],
        action: undefined,
      },
      {
        id: 'node-attributes',
        entity: 'Node',
        label: 'Attributes',
        options: ['Name', 'Age'],
        action: undefined,
      },
      {
        id: 'node-dynamic',
        entity: 'Node',
        label: 'Dynamic attributes',
        options: ['Nickname'],
        action: undefined,
      },
      {
        id: 'node-functions',
        entity: 'Node',
        label: 'Functions',
        options: [
          'Node number',
          'Find attribute (text to look for)',
          'First letters (attribute, how many)',
          'Initials (attribute)',
        ],
        action: undefined,
      },
      {
        id: 'ego-attributes',
        entity: 'Participant',
        label: 'Attributes',
        options: ['Name'],
        action: undefined,
      },
      {
        id: 'ego-functions',
        entity: 'Participant',
        label: 'Functions',
        options: [
          'First letters (attribute, how many)',
          'Initials (attribute)',
        ],
        action: undefined,
      },
      {
        id: 'interview',
        entity: undefined,
        label: 'Interview',
        options: ['Interview ID', 'Protocol name', 'Interview language'],
        action: undefined,
      },
      {
        id: 'functions',
        entity: undefined,
        label: 'Functions',
        options: ['Number of nodes (node type)', 'Today’s date'],
        action: undefined,
      },
    ]);
  });

  it('opens a node’s group with its Label, saying what it is, and the node being placed as that node', () => {
    const [first] = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
    });
    expect(first).toMatchObject({
      id: 'node-label',
      labelHidden: true,
      options: [{ label: 'Label', description: 'Text shown on the node' }],
    });

    const placing = sourceAt();
    const [placed] = entityGroups(
      enIntl,
      {
        ...placing,
        entities: placing.entities.map((entity) =>
          entity.role === 'node' ? { ...entity, placed: true } : entity,
        ),
      },
      { values: true, functions: true },
    );
    expect(placed?.options[0]?.description).toBe(
      'Text shown on the node being placed',
    );
  });

  it('lists a node that the stage offers only in another setting, first, with its Label disabled and the reason', () => {
    const groups = entityGroups(enIntl, sourceAt(['ego']), {
      values: true,
      functions: true,
      withheld: [
        {
          role: 'node',
          entity: 'node',
          type: PERSON,
          withheld: 'placesByDragging',
        },
      ],
    });
    expect(groups[0]).toMatchObject({
      id: 'node-label',
      entity: { id: 'node', label: 'Node' },
      options: [
        {
          label: 'Label',
          unavailableReason:
            'Available when Placing nodes is set to Tap to place',
        },
      ],
    });
    // Nothing else of the node is offered: no attributes, no functions.
    expect(
      groups.filter((group) => group.entity?.id === 'node').map((g) => g.id),
    ).toEqual(['node-label']);
    // Without values (the rule editor) it is not listed.
    expect(
      entityGroups(enIntl, sourceAt(['ego']), {
        values: false,
        functions: true,
        withheld: [
          {
            role: 'node',
            entity: 'node',
            type: PERSON,
            withheld: 'placesByDragging',
          },
        ],
      }).some((group) => group.entity?.id === 'node'),
    ).toBe(false);
  });

  it('draws a node’s heading in the colour of its type', () => {
    const [first] = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
    });
    expect(first?.entity?.color).toEqual(expect.stringMatching(/\S/));
  });

  it('offers to create a dynamic attribute only where the codebook’s editors are given, on the entity’s type', () => {
    const without = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
    });
    expect(without.some((group) => group.action !== undefined)).toBe(false);

    const create = vi.fn();
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
      createDynamicAttribute: create,
    });
    const node = groups.find((group) => group.id === 'node-dynamic');
    expect(node?.action).toMatchObject({
      label: 'Create dynamic attribute',
      description: 'Adds it to the Person node type.',
    });
    node?.action?.onAction();
    expect(create).toHaveBeenCalledWith({
      role: 'node',
      entity: 'node',
      type: PERSON,
    });

    // The participant has no dynamic attribute yet: its group is the row.
    const ego = groups.find((group) => group.id === 'ego-dynamic');
    expect(ego).toMatchObject({
      options: [],
      action: { description: 'Adds it to the participant.' },
    });
  });

  it('offers no function to insert where the owner of the text cannot be written, except Today’s date', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: false,
    });
    expect(groups.map((group) => group.id)).toEqual([
      'node-label',
      'node-attributes',
      'node-dynamic',
      'ego-attributes',
      'interview',
      'functions',
    ]);
    expect(groups.at(-1)?.options.map((option) => option.value)).toEqual([
      'now',
    ]);
  });

  it('lists the functions alone for a rule, without Today’s date', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: false,
      functions: true,
    });
    expect(groups.map((group) => group.id)).toEqual([
      'node-functions',
      'ego-functions',
      'functions',
    ]);
    expect(groups.at(-1)?.options.map((option) => option.label)).toEqual([
      'Number of nodes (node type)',
    ]);
  });

  // Validation accepts First letters and Initials of an edge end's Label,
  // and the interview reads them, so the menu offers them too.
  it('offers the ends of an edge First letters and Initials of their Label', () => {
    const source = sourceAt(['edgeFrom', 'edgeTo']);
    const groups = entityGroups(enIntl, source, {
      values: true,
      functions: true,
    });
    expect(
      groups.find((group) => group.id === 'edgeFrom-functions')?.options,
    ).toEqual([
      expect.objectContaining({ label: 'Node number' }),
      expect.objectContaining({ label: 'Find attribute (text to look for)' }),
      expect.objectContaining({ label: 'First letters (attribute, how many)' }),
      expect.objectContaining({ label: 'Initials (attribute)' }),
    ]);
    expect(
      textValueChoices(source, 'edgeFrom').map((option) => option.value),
    ).toEqual(['edgeFrom_label']);
  });
});

describe('a row that chooses a function', () => {
  it('names the function and the entity that it is read on', () => {
    expect(
      parseFunctionRow(functionRowValue('initials', 'dyadSource')),
    ).toEqual({ kind: 'initials', role: 'dyadSource' });
    expect(
      parseFunctionRow(functionRowValue('numberOfNodes', undefined)),
    ).toEqual({ kind: 'numberOfNodes', role: undefined });
    expect(parseFunctionRow('node_label')).toBeUndefined();
  });

  it('opens the function’s settings first, unless it has none', () => {
    const row = (value: string) => ({ value, label: '' });
    expect(
      opensFunctionSettings(row(functionRowValue('initials', 'node'))),
    ).toBe(true);
    expect(
      opensFunctionSettings(row(functionRowValue('nodeNumber', 'node'))),
    ).toBe(false);
    expect(opensFunctionSettings(row('now'))).toBe(false);
  });
});
