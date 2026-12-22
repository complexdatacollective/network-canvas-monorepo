import { describe, expect, it, vi } from 'vitest';

import {
  type Codebook,
  type ContextualBinding,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  interfaceTextValueContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { dynamicValueChoices } from '../../../localization/dynamicValueCatalog.ts';
import { enIntl } from '../../../testing/i18n.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import type { FunctionParameterSource } from '../editorEnvironment.ts';
import {
  entityGroups,
  functionRowValue,
  opensFunctionParameters,
  parseFunctionRow,
} from '../entityGroups.ts';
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
const sourceAtContext = (
  roles: readonly DynamicValueRole[] = ['node', 'ego'],
): DynamicValueSiteContext => ({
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
});

const sourceAt = (
  roles: readonly DynamicValueRole[] = ['node', 'ego'],
): FunctionParameterSource => {
  const context = sourceAtContext(roles);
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
  it('lists each entity’s attributes, dynamic attributes and functions, then the interview’s attributes and functions', () => {
    expect(
      outline(
        entityGroups(enIntl, sourceAt(), { values: true, functions: true }),
      ),
    ).toEqual([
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
        options: ['label', 'Nickname'],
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
        id: 'interview-attributes',
        entity: 'Interview',
        label: 'Attributes',
        options: ['Interview ID', 'Protocol name', 'Interview language'],
        action: undefined,
      },
      {
        id: 'interview-functions',
        entity: 'Interview',
        label: 'Functions',
        options: ['Number of nodes (node type)', 'Today’s date'],
        action: undefined,
      },
    ]);
  });

  it('lists a node’s label first among its dynamic attributes, saying what it is, and the node being placed as that node', () => {
    const dynamicOf = (groups: ReturnType<typeof entityGroups>) =>
      groups.find((group) => group.id === 'node-dynamic');
    const dynamic = dynamicOf(
      entityGroups(enIntl, sourceAt(), { values: true, functions: true }),
    );
    expect(dynamic?.options[0]).toMatchObject({
      label: 'label',
      description: 'Text shown on the node',
    });

    const placing = sourceAt();
    const placed = entityGroups(
      enIntl,
      {
        ...placing,
        entities: placing.entities.map((entity) =>
          entity.role === 'node' ? { ...entity, placed: true } : entity,
        ),
      },
      { values: true, functions: true },
    );
    expect(dynamicOf(placed)?.options[0]?.description).toBe(
      'Text shown on the node being placed',
    );
  });

  it('lists a node that the stage offers only in another setting, first, with its label disabled and the reason', () => {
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
      id: 'node-dynamic',
      label: 'Dynamic attributes',
      entity: { id: 'node', label: 'Node' },
      options: [
        {
          label: 'label',
          unavailableReason:
            'Available when Placing nodes is set to Tap to place',
        },
      ],
    });
    // Nothing else of the node is offered: no attributes, no functions.
    expect(
      groups.filter((group) => group.entity?.id === 'node').map((g) => g.id),
    ).toEqual(['node-dynamic']);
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
      description:
        'The new dynamic attribute is added to the Person node type.',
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
      action: {
        description: 'The new dynamic attribute is added to the participant.',
      },
    });
  });

  it('offers no function to insert where the owner of the text cannot be written, except Today’s date', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: false,
    });
    expect(groups.map((group) => group.id)).toEqual([
      'node-attributes',
      'node-dynamic',
      'ego-attributes',
      'interview-attributes',
      'interview-functions',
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
      'interview-functions',
    ]);
    expect(groups.at(-1)?.options.map((option) => option.label)).toEqual([
      'Number of nodes (node type)',
    ]);
  });

  // Validation accepts First letters and Initials of an edge end's Label,
  // and the interview reads them, so the menu offers them too.
  it('offers the ends of an edge First letters and Initials of their label', () => {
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
      entityGroups(enIntl, source, {
        values: true,
        functions: false,
        accepts: { type: 'text', role: 'edgeFrom', refusesEncrypted: false },
      }).flatMap((group) => group.options.map((option) => option.value)),
    ).toEqual(['edgeFrom_label']);
  });
});

/**
 * Built-in wording's own source: what its place shows (`context`) and its
 * binding (`contextual`), as `DynamicTextField` gives the editor.
 */
const wordingSource = (
  context: DynamicValueSiteContext,
): FunctionParameterSource => ({
  naming: namingFor(enIntl, { context }),
  choices: dynamicValueChoices(context),
  entities: entitiesInContext(context),
  codebook: CODEBOOK,
  readsDynamicAttributes: true,
});

describe('the groups of the Insert attribute menu in built-in wording', () => {
  // A name generator's notice: the stage's node type and the smallest
  // number of nodes that it asks for.
  const NOTICE = {
    count: { value: 'minimumNodes', required: [{}] },
    subject: { value: 'nodeType' },
  } as const satisfies ContextualBinding;

  it('lists its contextual attributes first, then what the stage can show', () => {
    const context: DynamicValueSiteContext = {
      ...sourceAtContext(['ego']),
      contextual: NOTICE,
    };
    const groups = outline(
      entityGroups(enIntl, wordingSource(context), {
        values: true,
        functions: false,
      }),
    );
    expect(groups[0]).toEqual({
      id: 'contextual',
      entity: undefined,
      label: 'Contextual attributes',
      options: ['Minimum number of nodes', 'Node type'],
      action: undefined,
    });
    expect(groups.map((group) => group.id)).toEqual([
      'contextual',
      'ego-attributes',
      'interview-attributes',
      'interview-functions',
    ]);
    // The groups of the old menu for built-in wording are gone.
    expect(groups.map((group) => group.label)).not.toContain('Placeholders');
    expect(groups.map((group) => group.label)).not.toContain(
      'Choices and numbers',
    );
  });

  it('lists a Boolean contextual attribute, which only Logic can use', () => {
    const context: DynamicValueSiteContext = {
      ...interfaceTextValueContext({
        isYou: { value: 'personIsParticipant' },
        name: { value: 'personName' },
      }),
    };
    const [contextual] = entityGroups(enIntl, wordingSource(context), {
      values: true,
      functions: false,
    });
    const isYou = contextual?.options.find(
      (option) => option.label === 'The person is the participant',
    );
    expect(isYou?.unavailableReason).toBe(
      'Use Logic to show different wording for each case',
    );
    expect(
      contextual?.options.find((option) => option.label === 'Person’s name')
        ?.unavailableReason,
    ).toBeUndefined();
  });

  it('offers interface text its contextual attributes and the interview’s, and nothing of a stage', () => {
    const context = interfaceTextValueContext({
      max: { value: 'maximumCharacters' },
    });
    expect(
      entityGroups(enIntl, wordingSource(context), {
        values: true,
        functions: false,
      }).map((group) => group.id),
    ).toEqual(['contextual', 'interview-attributes', 'interview-functions']);
  });
});

describe('the values that a parameter of a function can read', () => {
  const listed = (groups: ReturnType<typeof entityGroups>) =>
    groups.flatMap((group) => group.options.map((option) => option.label));

  it('are the values and functions of the type that it accepts, with no row that creates anything', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
      accepts: { type: 'number', refusesEncrypted: true },
    });
    expect(listed(groups)).toEqual([
      'Age',
      'Node number',
      'Number of nodes (node type)',
    ]);
    expect(groups.some((group) => group.action !== undefined)).toBe(false);
  });

  it('are, for a subject parameter, those of its own entity alone', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
      accepts: { type: 'text', role: 'ego', refusesEncrypted: false },
    });
    expect(groups.every((group) => group.entity?.label === 'Participant')).toBe(
      true,
    );
    expect(listed(groups)).toContain('Name');
  });

  it('leave out labels and dynamic attributes where they cannot be read, as in a rule', () => {
    const groups = entityGroups(
      enIntl,
      { ...sourceAt(), readsDynamicAttributes: false },
      {
        values: true,
        functions: false,
        accepts: { type: 'text', refusesEncrypted: false },
      },
    );
    expect(listed(groups)).not.toContain('label');
    expect(listed(groups)).not.toContain('Nickname');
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

  it('opens the function’s parameters first, unless it has none', () => {
    const row = (value: string) => ({ value, label: '' });
    expect(
      opensFunctionParameters(row(functionRowValue('initials', 'node'))),
    ).toBe(true);
    expect(
      opensFunctionParameters(row(functionRowValue('nodeNumber', 'node'))),
    ).toBe(false);
    expect(opensFunctionParameters(row('now'))).toBe(false);
  });
});
