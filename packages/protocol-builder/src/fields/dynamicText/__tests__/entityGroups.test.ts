import { describe, expect, it, vi } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type ContextualBinding,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  interfaceTextValueContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { dynamicValueChoices } from '../../../localization/dynamicValueCatalog.ts';
import { enIntl } from '../../../testing/i18n.ts';
import type { FunctionParameterSource } from '../editorEnvironment.ts';
import {
  entityGroups,
  functionRowValue,
  parseFunctionRow,
  sortFunctionOptions,
} from '../entityGroups.ts';
import { entitiesInContext } from '../useEditorEnvironment.ts';
import { namingFor } from '../valueNaming.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const EGO_NAME = testVariableId('ego-name');
const NICKNAME = testId('dynamic/nickname');
const ADULT = testId('dynamic/adult');
const TODAY = testId('dynamic/today');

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
    role === 'node'
      ? {
          [NICKNAME]: { name: 'Nickname', type: 'text' },
          [ADULT]: { name: 'Adult', type: 'boolean' },
        }
      : undefined,
  interviewDynamicAttributes: {
    [TODAY]: { name: 'Interview date', type: 'datetime' },
  },
});

const EDGE_TYPES = {
  [testTypeId('friend')]: { name: 'Friend', color: 'edge-color-seq-1' },
} as const satisfies Codebook['edge'];

const sourceAt = (
  roles: readonly DynamicValueRole[] = ['node', 'ego'],
): FunctionParameterSource => {
  const context = sourceAtContext(roles);
  return {
    naming: namingFor(enIntl, { context }),
    choices: dynamicValueChoices(context),
    entities: entitiesInContext(context),
    codebook: CODEBOOK,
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
  it('lists each entity’s label, attributes, dynamic attributes and functions, then the interview’s dynamic attributes, attributes and functions', () => {
    expect(
      outline(
        entityGroups(enIntl, sourceAt(), { values: true, functions: true }),
      ),
    ).toEqual([
      {
        id: 'node-label',
        entity: 'Node',
        label: undefined,
        options: ['label'],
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
        options: ['Adult', 'Nickname'],
        action: undefined,
      },
      {
        id: 'node-functions',
        entity: 'Node',
        label: 'Functions',
        options: [
          'Node number',
          'Find attribute (text to look for)',
          'First letters (text, how many)',
          'Initials (text)',
        ],
        action: undefined,
      },
      {
        id: 'ego-attributes',
        entity: 'Ego',
        label: 'Attributes',
        options: ['Name'],
        action: undefined,
      },
      {
        id: 'ego-functions',
        entity: 'Ego',
        label: 'Functions',
        options: ['First letters (text, how many)', 'Initials (text)'],
        action: undefined,
      },
      {
        id: 'interview-dynamic',
        entity: 'Interview',
        label: 'Dynamic attributes',
        options: ['Interview date'],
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
        options: [
          'Number of nodes (node type)',
          'Add (value, value)',
          'Subtract (subtract from, value to subtract)',
          'Multiply (value, value)',
          'Divide (value to divide, divide by)',
          'Average (value, value)',
          'Years since (date)',
          'Today’s date',
        ],
        action: undefined,
      },
    ]);
  });

  it('lists a node’s label by itself before its attributes, saying what it is, and the node being placed as that node', () => {
    const [first] = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
    });
    expect(first).toMatchObject({
      id: 'node-label',
      options: [{ label: 'label', description: 'Text shown on the node' }],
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
      id: 'node-label',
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

  it('offers to create a dynamic attribute only where the codebook’s editors are given, on the entity’s type or the interview', () => {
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
    expect(create).toHaveBeenCalledWith(
      { entity: 'node', type: PERSON },
      expect.any(Function),
    );
    const nameOf: unknown = create.mock.calls[0]?.[1];
    expect(typeof nameOf === 'function' && nameOf(NICKNAME)).toBe(
      dynamicValueNameFor({
        kind: 'dynamicAttribute',
        role: 'node',
        id: NICKNAME,
      }),
    );

    const interview = groups.find((group) => group.id === 'interview-dynamic');
    expect(interview?.action?.description).toBe(
      'The new dynamic attribute is added to the interview.',
    );
    interview?.action?.onAction();
    expect(create).toHaveBeenLastCalledWith(
      { entity: 'interview' },
      expect.any(Function),
    );

    // The participant has no dynamic attribute yet: its group is the row.
    const ego = groups.find((group) => group.id === 'ego-dynamic');
    expect(ego).toMatchObject({
      options: [],
      action: {
        description: 'The new dynamic attribute is added to the ego.',
      },
    });
  });

  it('offers no function to insert where the owner of the text cannot be written', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: false,
    });
    expect(groups.map((group) => group.id)).toEqual([
      'node-label',
      'node-attributes',
      'node-dynamic',
      'ego-attributes',
      'interview-dynamic',
      'interview-attributes',
    ]);
  });

  it('lists the functions alone for a rule', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: false,
      functions: true,
    });
    expect(groups.map((group) => group.id)).toEqual([
      'node-functions',
      'ego-functions',
      'interview-functions',
    ]);
    expect(groups.at(-1)?.options.map((option) => option.label)).toContain(
      'Today’s date',
    );
  });

  // The Label is wording and never a parameter, and nothing else of an end
  // of an edge can be read, so these functions would have nothing to read.
  it('offers the ends of an edge their label, and neither First letters nor Initials', () => {
    const source = sourceAt(['edgeFrom', 'edgeTo']);
    const groups = entityGroups(enIntl, source, {
      values: true,
      functions: true,
    });
    expect(groups.map((group) => group.id)).toEqual(
      expect.arrayContaining(['edgeFrom-label', 'edgeTo-label']),
    );
    expect(
      groups.find((group) => group.id === 'edgeFrom-functions')?.options,
    ).toEqual([
      expect.objectContaining({ label: 'Node number' }),
      expect.objectContaining({ label: 'Find attribute (text to look for)' }),
    ]);
    expect(
      entityGroups(enIntl, source, {
        values: true,
        functions: false,
        accepts: { type: 'text', role: 'edgeFrom' },
      }).flatMap((group) => group.options.map((option) => option.value)),
    ).toEqual([]);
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
      'interview-dynamic',
      'interview-attributes',
    ]);
    // The groups of the old menu for built-in wording are gone.
    expect(groups.map((group) => group.label)).not.toContain('Placeholders');
    expect(groups.map((group) => group.label)).not.toContain(
      'Choices and numbers',
    );
  });

  it('lists a Boolean contextual attribute, which only Logic can use', () => {
    const context: DynamicValueSiteContext = {
      ...interfaceTextValueContext(
        {
          isYou: { value: 'personIsParticipant' },
          name: { value: 'personName' },
        },
        CODEBOOK,
      ),
    };
    const [contextual] = entityGroups(enIntl, wordingSource(context), {
      values: true,
      functions: false,
    });
    const isYou = contextual?.options.find(
      (option) => option.label === 'The person is the participant',
    );
    expect(isYou?.unavailableReason).toBe(
      'Use conditional text to show different words for each case',
    );
    expect(
      contextual?.options.find((option) => option.label === 'Person’s name')
        ?.unavailableReason,
    ).toBeUndefined();
  });

  it('offers interface text its contextual attributes and the interview’s, and nothing of a stage', () => {
    const context = interfaceTextValueContext(
      { max: { value: 'maximumCharacters' } },
      {
        ...CODEBOOK,
        interview: {
          dynamicAttributes: {
            [TODAY]: {
              name: 'Interview date',
              type: 'datetime',
              value: { date: '2026-01-31' },
            },
          },
        },
      },
    );
    expect(
      entityGroups(enIntl, wordingSource(context), {
        values: true,
        functions: false,
      }).map((group) => group.id),
    ).toEqual(['contextual', 'interview-dynamic', 'interview-attributes']);
  });
});

describe('the values that a parameter of a function can read', () => {
  const listed = (groups: ReturnType<typeof entityGroups>) =>
    groups.flatMap((group) => group.options.map((option) => option.label));

  it('are the values and functions of the type that it accepts, with no row that creates anything', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
      accepts: { type: 'number' },
    });
    expect(listed(groups)).toEqual([
      'Age',
      'Node number',
      'Number of nodes (node type)',
      'Add (value, value)',
      'Subtract (subtract from, value to subtract)',
      'Multiply (value, value)',
      'Divide (value to divide, divide by)',
      'Average (value, value)',
      'Years since (date)',
    ]);
    expect(groups.some((group) => group.action !== undefined)).toBe(false);
  });

  it('are, for a subject parameter, those of its own entity alone', () => {
    const groups = entityGroups(enIntl, sourceAt(), {
      values: true,
      functions: true,
      accepts: { type: 'text', role: 'ego' },
    });
    expect(groups.every((group) => group.entity?.label === 'Ego')).toBe(true);
    expect(listed(groups)).toContain('Name');
  });

  it.each(['text', 'number', 'datetime'] as const)(
    'never include a label, for a parameter of type %s',
    (type) => {
      const groups = entityGroups(enIntl, sourceAt(), {
        values: true,
        functions: true,
        accepts: { type },
      });
      expect(groups.length).toBeGreaterThan(0);
      expect(listed(groups)).not.toContain('label');
    },
  );

  it('include the dynamic attributes of the type that it accepts', () => {
    const of = (type: 'text' | 'datetime') =>
      listed(
        entityGroups(enIntl, sourceAt(), {
          values: true,
          functions: false,
          accepts: { type },
        }),
      );
    expect(of('text')).toContain('Nickname');
    expect(of('text')).not.toContain('Adult');
    expect(of('datetime')).toEqual(['Interview date']);
  });
});

describe('Number of edges', () => {
  const NUMBER_OF_EDGES = 'Number of edges (any type)';
  const labelsOf = (
    source: FunctionParameterSource,
    accepts?: Parameters<typeof entityGroups>[2]['accepts'],
  ) =>
    entityGroups(enIntl, source, {
      values: true,
      functions: true,
      ...(accepts !== undefined && { accepts }),
    }).map(({ id, options }) => [id, options.map(({ label }) => label)]);
  const withEdges = (
    roles?: readonly DynamicValueRole[],
  ): FunctionParameterSource => ({
    ...sourceAt(roles),
    codebook: { ...CODEBOOK, edge: EDGE_TYPES },
  });

  it('is listed after Node number for each node, and never for the ego or the interview', () => {
    const groups = Object.fromEntries(
      labelsOf(withEdges(['dyadSource', 'dyadTarget', 'ego'])),
    ) as Record<string, string[]>;
    expect(groups['dyadSource-functions']?.slice(0, 2)).toEqual([
      'Node number',
      NUMBER_OF_EDGES,
    ]);
    expect(groups['dyadTarget-functions']).toContain(NUMBER_OF_EDGES);
    expect(groups['ego-functions']).not.toContain(NUMBER_OF_EDGES);
    expect(groups['interview-functions']).not.toContain(NUMBER_OF_EDGES);
  });

  it('is offered where a number is, and not where text is', () => {
    const offered = (type: 'number' | 'text') =>
      labelsOf(withEdges(), { type }).flat(2);
    expect(offered('number')).toContain(NUMBER_OF_EDGES);
    expect(offered('text')).not.toContain(NUMBER_OF_EDGES);
  });

  it('is hidden while the codebook has no edge type', () => {
    expect(labelsOf(sourceAt()).flat(2)).toContain('Node number');
    expect(labelsOf(sourceAt()).flat(2)).not.toContain(NUMBER_OF_EDGES);
  });

  it('can be sorted by, in several rules, each for its own edge type', () => {
    const sorted = (source: FunctionParameterSource) =>
      sortFunctionOptions(enIntl, source, 'nodes').map(
        ({ option, repeatable }) => [option.label, repeatable],
      );
    expect(sorted(withEdges())).toContainEqual([NUMBER_OF_EDGES, true]);
    expect(sorted(sourceAt())).not.toContainEqual([NUMBER_OF_EDGES, true]);
    expect(
      sortFunctionOptions(enIntl, withEdges(), 'dataFile').map(
        ({ option }) => option.label,
      ),
    ).toEqual(['Existing order']);
  });
});

describe('the functions that a sort rule can sort by', () => {
  const offeredTo = (site: 'nodes' | 'dataFile') =>
    sortFunctionOptions(enIntl, sourceAt(), site).map(
      ({ option, repeatable }) => [option.label, repeatable],
    );

  it('are Existing order first, then those that can read the node, each with whether several rules can use it', () => {
    expect(offeredTo('nodes')).toEqual([
      ['Existing order', false],
      ['Node number', false],
      ['Find attribute (text to look for)', true],
      ['First letters (text, how many)', true],
      ['Initials (text)', true],
      ['Add (value, value)', true],
      ['Subtract (subtract from, value to subtract)', true],
      ['Multiply (value, value)', true],
      ['Divide (value to divide, divide by)', true],
      ['Average (value, value)', true],
      ['Years since (date)', true],
    ]);
  });

  it('are Existing order alone for the rows of a data file', () => {
    expect(offeredTo('dataFile')).toEqual([['Existing order', false]]);
  });

  it.each([
    ['the Insert menu', { values: true, functions: true }],
    ['a rule of a filter', { values: false, functions: true }],
    [
      'a parameter or the value of a dynamic attribute',
      { values: true, functions: true, accepts: { type: 'number' } },
    ],
  ] as const)('leave Existing order out of %s', (_place, options) => {
    const labels = entityGroups(enIntl, sourceAt(), options).flatMap((group) =>
      group.options.map((option) => option.label),
    );
    expect(labels).toContain('Node number');
    expect(labels).not.toContain('Existing order');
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
});
