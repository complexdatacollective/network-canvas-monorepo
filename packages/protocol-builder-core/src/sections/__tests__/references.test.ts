import { describe, expect, it } from 'vitest';

import { entityTypeWithAttributes } from '@codaco/protocol-validation';
import { attributeName, formOf } from '@codaco/protocol-validation/testing';

import type { SectionDoc } from '../apply.ts';
import {
  assembledProtocol,
  entityTypeReferences,
  layoutReferences,
  sectionReferenceAt,
  sweepReferences,
  variableReferences,
} from '../references.ts';
import { sectionId } from '../taxonomy.ts';

const PERSON = crypto.randomUUID();
const ORG = crypto.randomUUID();
const PLACE = crypto.randomUUID();
const KNOWS = crypto.randomUUID();

const nodeType = (name: string): SectionDoc => ({
  name,
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
});

const KNOWS_SECTION = sectionId({ kind: 'codebookEdge', typeId: KNOWS });

const documentsWithRules = (
  endpointRules: { sourceType: string; targetType: string }[],
): Record<string, SectionDoc> => ({
  [sectionId({ kind: 'settings' })]: {},
  [sectionId({ kind: 'stageOrder' })]: { stages: [] },
  [sectionId({ kind: 'codebookNode', typeId: PERSON })]: nodeType('Person'),
  [sectionId({ kind: 'codebookNode', typeId: PLACE })]: nodeType('Place'),
  [KNOWS_SECTION]: {
    name: 'Knows',
    color: 'edge-color-seq-1',
    endpointRules,
  },
});

// Deleting a type, as a host does: what it has is read, then its section goes,
// then the sweep removes what still names it.
const deleteType = (
  documents: Record<string, SectionDoc>,
  entity: 'node' | 'edge',
  typeId: string,
) => {
  const section = sectionId({
    kind: entity === 'node' ? 'codebookNode' : 'codebookEdge',
    typeId,
  });
  const type = entityTypeWithAttributes(entity, typeId, documents[section]);
  delete documents[section];
  return sweepReferences(documents, (current) =>
    entityTypeReferences(assembledProtocol(current), type),
  );
};

// Deleting the Organisation node type, as a host does: its section goes, then
// the sweep removes what still names it.
const deleteOrg = (documents: Record<string, SectionDoc>) =>
  deleteType(documents, 'node', ORG);

describe('reference sweep', () => {
  it.each([
    {
      name: 'the only rule',
      rules: [{ sourceType: ORG, targetType: PERSON }],
    },
    {
      name: 'one of several rules',
      rules: [
        { sourceType: PERSON, targetType: PLACE },
        { sourceType: ORG, targetType: PERSON },
      ],
    },
  ])(
    'leaves an endpoint rule naming the deleted node type when it is $name',
    ({ rules }) => {
      const documents = documentsWithRules(rules);
      const ruleIndex = rules.findIndex(({ sourceType }) => sourceType === ORG);

      const { rewritten, remaining } = deleteOrg(documents);

      expect(rewritten.size).toBe(0);
      expect(remaining).toEqual([
        {
          sectionId: KNOWS_SECTION,
          path: ['endpointRules', ruleIndex, 'sourceType'],
        },
      ]);
      expect(documents[KNOWS_SECTION]?.endpointRules).toEqual(rules);
    },
  );
});

describe('stage subject references', () => {
  const PEOPLE = crypto.randomUUID();
  const PLACES = crypto.randomUUID();
  const nameGenerator = (types: string[]): SectionDoc => ({
    type: 'NameGenerator',
    label: 'Names',
    subject: { entity: 'node', types },
    form: { fields: [] },
    prompts: [{ id: crypto.randomUUID(), text: { en: 'Who?' } }],
  });
  const documents: Record<string, SectionDoc> = {
    [sectionId({ kind: 'settings' })]: {},
    [sectionId({ kind: 'stageOrder' })]: { stages: [PEOPLE, PLACES] },
    [sectionId({ kind: 'codebookNode', typeId: PERSON })]: nodeType('Person'),
    [sectionId({ kind: 'codebookNode', typeId: PLACE })]: nodeType('Place'),
    [sectionId({ kind: 'stage', stageId: PEOPLE })]: nameGenerator([PERSON]),
    [sectionId({ kind: 'stage', stageId: PLACES })]: nameGenerator([PLACE]),
  };
  const referencesTo = (typeId: string) =>
    entityTypeReferences(
      assembledProtocol(documents),
      entityTypeWithAttributes('node', typeId, undefined),
    );

  it("a node type in a stage's types list is a reference to that type only", () => {
    expect(referencesTo(PERSON)).toEqual([
      {
        sectionId: sectionId({ kind: 'stage', stageId: PEOPLE }),
        path: ['subject', 'types', 0],
      },
    ]);
    expect(referencesTo(PLACE)).toEqual([
      {
        sectionId: sectionId({ kind: 'stage', stageId: PLACES }),
        path: ['subject', 'types', 0],
      },
    ]);
    expect(referencesTo(ORG)).toEqual([]);
  });
});

describe('deleting a node type that a stage is about', () => {
  const STAGE = crypto.randomUUID();
  const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE });
  const VARIABLE = crypto.randomUUID();
  const documentsWith = (stage: SectionDoc): Record<string, SectionDoc> => ({
    [sectionId({ kind: 'settings' })]: {},
    [sectionId({ kind: 'stageOrder' })]: { stages: [STAGE] },
    [sectionId({ kind: 'codebookNode', typeId: PLACE })]: nodeType('Place'),
    [STAGE_SECTION]: stage,
  });

  it('leaves a stage whose only type it is, and reports the stage', () => {
    const stage: SectionDoc = {
      id: STAGE,
      type: 'NameGenerator',
      label: 'Names',
      subject: { entity: 'node', types: [ORG] },
      form: {
        title: { en: 'About them' },
        ...formOf([
          {
            id: crypto.randomUUID(),
            variable: VARIABLE,
            prompt: { en: 'Name' },
          },
        ]),
      },
      prompts: [{ id: crypto.randomUUID(), text: { en: 'Who?' } }],
    };
    const documents = documentsWith(stage);
    const before = structuredClone(stage);

    const { rewritten, remaining } = deleteOrg(documents);

    expect(rewritten.size).toBe(0);
    expect(remaining).toEqual(
      expect.arrayContaining([
        { sectionId: STAGE_SECTION, path: ['subject', 'types', 0] },
        { sectionId: STAGE_SECTION, path: ['form', 'fields', 0, 'variable'] },
      ]),
    );
    expect(documents[STAGE_SECTION]).toEqual(before);
  });

  // A census prompt that lists several types resolves its node references
  // against none of them, and validation refuses any such reference there
  // (see multi-type-stage-references.test.ts in protocol-validation), so
  // dropping the deleted type from the list leaves nothing naming it.
  it('drops it from a census prompt that lists other types too', () => {
    const documents = documentsWith({
      id: STAGE,
      type: 'DyadCensus',
      label: 'Pairs',
      prompts: [
        {
          id: crypto.randomUUID(),
          text: { en: 'Do they know each other?' },
          createEdge: KNOWS,
          nodeTypes: [ORG, PLACE],
        },
      ],
    });

    const { rewritten, remaining } = deleteOrg(documents);

    expect(remaining).toEqual([]);
    expect(rewritten.get(STAGE_SECTION)?.prompts).toEqual([
      expect.objectContaining({ nodeTypes: [PLACE] }),
    ]);
  });

  it('takes it out of the rules and sort rules about the contextual attribute Node type', () => {
    const THIRD = crypto.randomUUID();
    const nodeTypeRule = (operator: string, value: unknown) => ({
      id: crypto.randomUUID(),
      type: 'contextual',
      options: { attribute: 'node_type', operator, value },
    });
    const kept = nodeTypeRule('EXACTLY', PLACE);
    const listed = nodeTypeRule('INCLUDES', [ORG, PLACE]);
    const documents = {
      ...documentsWith({
        id: STAGE,
        type: 'Sociogram',
        label: 'Map',
        subject: { entity: 'node', types: [ORG, PLACE, THIRD] },
        layout: crypto.randomUUID(),
        background: { concentricCircles: 4 },
        conditions: {
          [crypto.randomUUID()]: {
            join: 'OR',
            rules: [kept, listed, nodeTypeRule('EXACTLY', ORG)],
          },
        },
        prompts: [
          {
            id: crypto.randomUUID(),
            text: { en: 'Place them' },
            sortOrder: [
              {
                id: crypto.randomUUID(),
                contextual: 'nodeType',
                order: [ORG, THIRD, PLACE],
              },
            ],
          },
        ],
      }),
      [sectionId({ kind: 'codebookNode', typeId: THIRD })]: nodeType('Third'),
    };

    const { rewritten, remaining } = deleteOrg(documents);

    expect(remaining).toEqual([]);
    const stage = rewritten.get(STAGE_SECTION);
    expect(Object.values(Object(stage?.conditions))).toEqual([
      {
        join: 'OR',
        rules: [
          kept,
          { ...listed, options: { ...listed.options, value: [PLACE] } },
        ],
      },
    ]);
    expect(stage?.prompts).toEqual([
      expect.objectContaining({
        sortOrder: [expect.objectContaining({ order: [THIRD, PLACE] })],
      }),
    ]);
  });

  const composerEntry = (type: string, name: string) => ({
    id: crypto.randomUUID(),
    subject: { entity: 'node', type },
    label: { en: name },
    quickAdd: VARIABLE,
  });
  const composer = (entries: SectionDoc[]): SectionDoc => ({
    id: STAGE,
    type: 'NetworkComposer',
    label: 'Network',
    nodes: entries,
    layout: crypto.randomUUID(),
    background: { concentricCircles: 4 },
  });

  it('deleting a node type that one of two Composer node entries names removes that entry', () => {
    const place = composerEntry(PLACE, 'Add a place');
    const documents = documentsWith(
      composer([composerEntry(ORG, 'Add an organisation'), place]),
    );

    const { rewritten, remaining } = deleteOrg(documents);

    expect(remaining).toEqual([]);
    expect(rewritten.get(STAGE_SECTION)?.nodes).toEqual([place]);
  });

  it("refuses deleting the node type of a Composer's only node entry", () => {
    const stage = composer([composerEntry(ORG, 'Add an organisation')]);
    const documents = documentsWith(stage);
    const before = structuredClone(stage);

    const { rewritten, remaining } = deleteOrg(documents);

    expect(rewritten.size).toBe(0);
    expect(remaining).toEqual(
      expect.arrayContaining([
        { sectionId: STAGE_SECTION, path: ['nodes', 0, 'subject', 'type'] },
      ]),
    );
    expect(documents[STAGE_SECTION]).toEqual(before);
  });
});

describe('deleting a layout', () => {
  const SEATING = crypto.randomUUID();
  const NAMES = crypto.randomUUID();
  const STORY = crypto.randomUUID();
  const NAMES_SECTION = sectionId({ kind: 'stage', stageId: NAMES });
  const STORY_SECTION = sectionId({ kind: 'stage', stageId: STORY });
  const PLACED = crypto.randomUUID();
  const NAMED = crypto.randomUUID();

  const nameGenerator: SectionDoc = {
    id: NAMES,
    type: 'NameGenerator',
    label: 'Names',
    subject: { entity: 'node', types: [PERSON] },
    form: {
      title: { en: 'About them' },
      ...formOf([
        {
          id: crypto.randomUUID(),
          variable: crypto.randomUUID(),
          prompt: { en: 'Name' },
        },
      ]),
    },
    prompts: [{ id: crypto.randomUUID(), text: { en: 'Who?' } }],
    skipLogic: {
      action: 'SKIP',
      filter: {
        join: 'OR',
        rules: [
          {
            id: PLACED,
            type: 'node',
            options: { type: PERSON, attribute: SEATING, operator: 'EXISTS' },
          },
          {
            id: NAMED,
            type: 'node',
            options: { type: PERSON, operator: 'EXISTS' },
          },
        ],
      },
    },
  };

  const narrative: SectionDoc = {
    id: STORY,
    type: 'Narrative',
    label: 'Story',
    subject: { entity: 'node', types: [PERSON] },
    background: { concentricCircles: 4 },
    presets: [
      { id: crypto.randomUUID(), label: { en: 'Seats' }, layout: SEATING },
    ],
  };

  // The layout's section is gone, as a host removes it before asking what
  // still names it.
  const documentsWith = (
    stages: Record<string, SectionDoc>,
  ): Record<string, SectionDoc> => ({
    [sectionId({ kind: 'settings' })]: {},
    [sectionId({ kind: 'stageOrder' })]: {
      stages: Object.values(stages).map(({ id }) => id),
    },
    [sectionId({ kind: 'codebookNode', typeId: PERSON })]: nodeType('Person'),
    ...stages,
  });

  const ruleIds = (documents: Record<string, SectionDoc>) => {
    const rules: unknown = Reflect.get(
      Reflect.get(
        Reflect.get(documents[NAMES_SECTION] ?? {}, 'skipLogic') ?? {},
        'filter',
      ) ?? {},
      'rules',
    );
    return Array.isArray(rules)
      ? rules.map((rule: unknown) =>
          typeof rule === 'object' && rule !== null
            ? Reflect.get(rule, 'id')
            : undefined,
        )
      : [];
  };

  it('deleting a layout removes a filter rule that names it', () => {
    const documents = documentsWith({ [NAMES_SECTION]: nameGenerator });

    expect(
      layoutReferences(assembledProtocol(documents), SEATING).stages,
    ).toEqual([]);
    const { rewritten, remaining } = sweepReferences(
      documents,
      (current) => layoutReferences(assembledProtocol(current), SEATING).rules,
    );

    expect(remaining).toEqual([]);
    expect([...rewritten.keys()]).toEqual([NAMES_SECTION]);
    expect(ruleIds(documents)).toEqual([NAMED]);
  });

  it('lists a Narrative preset naming a layout as a stage reference, not a rule', () => {
    const documents = documentsWith({ [STORY_SECTION]: narrative });

    const { stages, rules } = layoutReferences(
      assembledProtocol(documents),
      SEATING,
    );

    expect(stages).toEqual([
      { sectionId: STORY_SECTION, path: ['presets', 0, 'layout'] },
    ]);
    // A preset is an entry of its list, so a host asks for the stage
    // references first and refuses: the host suites delete a layout only one
    // of two presets names and check that both presets are kept.
    expect(rules).toEqual([]);
  });

  it('lists the stage and the filter rule naming a layout apart', () => {
    const documents = documentsWith({
      [NAMES_SECTION]: nameGenerator,
      [STORY_SECTION]: narrative,
    });

    const { stages, rules } = layoutReferences(
      assembledProtocol(documents),
      SEATING,
    );

    expect(stages).toEqual([
      { sectionId: STORY_SECTION, path: ['presets', 0, 'layout'] },
    ]);
    expect(rules).toEqual([
      {
        sectionId: NAMES_SECTION,
        path: ['skipLogic', 'filter', 'rules', 0, 'options', 'attribute'],
      },
    ]);
  });

  it('routes a path under codebook.layouts to the layout’s section', () => {
    expect(
      sectionReferenceAt(['codebook', 'layouts', SEATING, 'name'], []),
    ).toEqual({
      sectionId: sectionId({ kind: 'codebookLayout', layoutId: SEATING }),
      path: ['name'],
    });
  });
});

describe('deleting what a Narrative highlight names', () => {
  const STORY = crypto.randomUUID();
  const STORY_SECTION = sectionId({ kind: 'stage', stageId: STORY });
  const LAYOUT = crypto.randomUUID();
  const CLOSE = crypto.randomUUID();
  const TRUSTED = crypto.randomUUID();
  const FAVOURITE = crypto.randomUUID();
  const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
  const PLACE_SECTION = sectionId({ kind: 'codebookNode', typeId: PLACE });

  const withBooleans = (name: string, variables: string[]): SectionDoc => ({
    ...nodeType(name),
    variables: Object.fromEntries(
      variables.map((variable) => [
        variable,
        { name: variable, type: 'boolean' },
      ]),
    ),
  });
  const attribute = (type: string, variable: string) => ({
    id: crypto.randomUUID(),
    type,
    variable,
  });
  const highlight = (
    label: string,
    attributes: ReturnType<typeof attribute>[],
  ) => ({ id: crypto.randomUUID(), label: { en: label }, attributes });

  const documentsWith = (
    types: string[],
    highlights: ReturnType<typeof highlight>[],
  ): Record<string, SectionDoc> => ({
    [sectionId({ kind: 'settings' })]: {},
    [sectionId({ kind: 'stageOrder' })]: { stages: [STORY] },
    [sectionId({ kind: 'codebookLayout', layoutId: LAYOUT })]: {
      name: 'Map',
    },
    [PERSON_SECTION]: withBooleans('Person', [CLOSE, TRUSTED]),
    [PLACE_SECTION]: withBooleans('Place', [FAVOURITE]),
    [STORY_SECTION]: {
      id: STORY,
      type: 'Narrative',
      label: 'Story',
      subject: { entity: 'node', types },
      background: { concentricCircles: 4 },
      presets: [
        {
          id: crypto.randomUUID(),
          label: { en: 'Everyone' },
          layout: LAYOUT,
          highlight: highlights,
        },
      ],
    },
  });
  const highlightsIn = (documents: Record<string, SectionDoc>) =>
    Reflect.get(
      Object(Reflect.get(Object(documents[STORY_SECTION]), 'presets')[0]),
      'highlight',
    );

  it('removes the highlight whose only attribute is the deleted variable', () => {
    const kept = highlight('Kept', [attribute(PERSON, TRUSTED)]);
    const documents = documentsWith(
      [PERSON],
      [highlight('Close', [attribute(PERSON, CLOSE)]), kept],
    );
    documents[PERSON_SECTION] = withBooleans('Person', [TRUSTED]);

    const { remaining } = sweepReferences(documents, (current) =>
      variableReferences(
        assembledProtocol(current),
        { entity: 'node', type: PERSON },
        CLOSE,
      ),
    );

    expect(remaining).toEqual([]);
    expect(highlightsIn(documents)).toEqual([kept]);
  });

  it('removes only the deleted type’s attribute from a highlight that names another type too', () => {
    const personRow = attribute(PERSON, CLOSE);
    const both = highlight('Both', [personRow, attribute(PLACE, FAVOURITE)]);
    const documents = documentsWith([PERSON, PLACE], [both]);

    const { remaining } = deleteType(documents, 'node', PLACE);

    expect(remaining).toEqual([]);
    expect(highlightsIn(documents)).toEqual([
      { ...both, attributes: [personRow] },
    ]);
  });

  it('removes a highlight that names only the deleted type', () => {
    const personOnly = highlight('People', [attribute(PERSON, CLOSE)]);
    const documents = documentsWith(
      [PERSON, PLACE],
      [personOnly, highlight('Places', [attribute(PLACE, FAVOURITE)])],
    );

    const { remaining } = deleteType(documents, 'node', PLACE);

    expect(remaining).toEqual([]);
    expect(highlightsIn(documents)).toEqual([personOnly]);
  });
});

// Only a Narrative highlight goes with its last attribute. Any other entry
// whose own list a deletion would leave empty stays, and the host reports the
// reference, as it does for a stage filter with one rule.
describe('deleting what the only entry of a required list names', () => {
  const STORY = crypto.randomUUID();
  const NAMES = crypto.randomUUID();
  const MAP = crypto.randomUUID();
  const STORY_SECTION = sectionId({ kind: 'stage', stageId: STORY });
  const NAMES_SECTION = sectionId({ kind: 'stage', stageId: NAMES });
  const MAP_SECTION = sectionId({ kind: 'stage', stageId: MAP });
  const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
  const LAYOUT = crypto.randomUUID();
  const LAYOUT_SECTION = sectionId({
    kind: 'codebookLayout',
    layoutId: LAYOUT,
  });
  const OTHER_LAYOUT = crypto.randomUUID();
  const OTHER_LAYOUT_SECTION = sectionId({
    kind: 'codebookLayout',
    layoutId: OTHER_LAYOUT,
  });
  const AGE = crypto.randomUUID();
  const CLOSE = crypto.randomUUID();

  const filterOn = (attribute: string) => ({
    rules: [
      {
        id: crypto.randomUUID(),
        type: 'node',
        options: { type: PERSON, attribute, operator: 'EXISTS' },
      },
    ],
  });

  const documentsWith = (
    stages: Record<string, SectionDoc>,
  ): Record<string, SectionDoc> => ({
    [sectionId({ kind: 'settings' })]: {},
    [sectionId({ kind: 'stageOrder' })]: {
      stages: Object.values(stages).map(({ id }) => id),
    },
    [LAYOUT_SECTION]: { name: 'Map' },
    [OTHER_LAYOUT_SECTION]: { name: 'Other map' },
    [PERSON_SECTION]: {
      ...nodeType('Person'),
      variables: {
        [AGE]: { name: 'age', type: 'number' },
        [CLOSE]: { name: 'close', type: 'boolean' },
      },
    },
    ...stages,
  });

  const narrative = (filterAttribute: string): SectionDoc => ({
    id: STORY,
    type: 'Narrative',
    label: 'Story',
    subject: { entity: 'node', types: [PERSON] },
    background: { concentricCircles: 4 },
    presets: [
      {
        id: crypto.randomUUID(),
        label: { en: 'Adults' },
        layout: LAYOUT,
        filter: filterOn(filterAttribute),
      },
      { id: crypto.randomUUID(), label: { en: 'Everyone' }, layout: LAYOUT },
    ],
  });

  const nameGenerator: SectionDoc = {
    id: NAMES,
    type: 'NameGenerator',
    label: 'Names',
    subject: { entity: 'node', types: [PERSON] },
    form: {
      title: { en: 'About them' },
      ...formOf([
        {
          id: crypto.randomUUID(),
          variable: crypto.randomUUID(),
          prompt: { en: 'Name' },
        },
      ]),
    },
    prompts: [{ id: crypto.randomUUID(), text: { en: 'Who?' } }],
    panels: [
      {
        id: crypto.randomUUID(),
        title: { en: 'Adults' },
        dataSource: 'existing',
        filter: filterOn(AGE),
      },
    ],
  };

  const sociogram: SectionDoc = {
    id: MAP,
    type: 'Sociogram',
    label: 'Map',
    subject: { entity: 'node', types: [PERSON] },
    layout: LAYOUT,
    background: { concentricCircles: 4 },
    prompts: [
      { id: crypto.randomUUID(), text: { en: 'Place them' } },
      {
        id: crypto.randomUUID(),
        text: { en: 'Who is close?' },
        highlight: [{ id: crypto.randomUUID(), type: PERSON, variable: CLOSE }],
      },
    ],
  };

  const deleteVariable = (
    documents: Record<string, SectionDoc>,
    variable: string,
  ) => {
    const person = documents[PERSON_SECTION] ?? {};
    const variables: unknown = Reflect.get(person, 'variables');
    documents[PERSON_SECTION] = {
      ...person,
      variables: Object.fromEntries(
        Object.entries(Object(variables)).filter(([id]) => id !== variable),
      ),
    };
    return sweepReferences(documents, (current) =>
      variableReferences(
        assembledProtocol(current),
        { entity: 'node', type: PERSON },
        variable,
      ),
    );
  };

  it('keeps a Narrative preset whose filter’s only rule names a deleted variable, and reports the rule', () => {
    const story = narrative(AGE);
    const documents = documentsWith({ [STORY_SECTION]: story });

    const { rewritten, remaining } = deleteVariable(documents, AGE);

    expect(rewritten.size).toBe(0);
    expect(remaining).toEqual([
      {
        sectionId: STORY_SECTION,
        path: ['presets', 0, 'filter', 'rules', 0, 'options', 'attribute'],
      },
    ]);
    expect(documents[STORY_SECTION]).toEqual(story);
  });

  it('keeps a Narrative preset whose filter’s only rule names a deleted layout, and reports the rule', () => {
    const story = narrative(OTHER_LAYOUT);
    const documents = documentsWith({ [STORY_SECTION]: story });
    delete documents[OTHER_LAYOUT_SECTION];

    expect(
      layoutReferences(assembledProtocol(documents), OTHER_LAYOUT).stages,
    ).toEqual([]);
    const { rewritten, remaining } = sweepReferences(
      documents,
      (current) =>
        layoutReferences(assembledProtocol(current), OTHER_LAYOUT).rules,
    );

    expect(rewritten.size).toBe(0);
    expect(remaining).toEqual([
      {
        sectionId: STORY_SECTION,
        path: ['presets', 0, 'filter', 'rules', 0, 'options', 'attribute'],
      },
    ]);
    expect(documents[STORY_SECTION]).toEqual(story);
  });

  it('keeps a side panel whose filter’s only rule names a deleted variable, and reports the rule', () => {
    const documents = documentsWith({ [NAMES_SECTION]: nameGenerator });

    const { rewritten, remaining } = deleteVariable(documents, AGE);

    expect(rewritten.size).toBe(0);
    expect(remaining).toEqual([
      {
        sectionId: NAMES_SECTION,
        path: ['panels', 0, 'filter', 'rules', 0, 'options', 'attribute'],
      },
    ]);
    expect(documents[NAMES_SECTION]).toEqual(nameGenerator);
  });

  it('keeps a Sociogram highlight task whose only attribute is a deleted variable, and reports it', () => {
    const documents = documentsWith({ [MAP_SECTION]: sociogram });

    const { rewritten, remaining } = deleteVariable(documents, CLOSE);

    expect(rewritten.size).toBe(0);
    expect(remaining).toEqual([
      {
        sectionId: MAP_SECTION,
        path: ['prompts', 1, 'highlight', 0, 'variable'],
      },
    ]);
    expect(documents[MAP_SECTION]).toEqual(sociogram);
  });
});

// A function that a filter compares can read what belongs to any type, so a
// stage of one type can read another type that it does not name.
describe('deleting what a function in a filter reads', () => {
  const STAGE = crypto.randomUUID();
  const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE });
  const PLACE_SECTION = sectionId({ kind: 'codebookNode', typeId: PLACE });
  const SIZE = crypto.randomUUID();
  const DOUBLE = crypto.randomUUID();
  const DURATION = crypto.randomUUID();
  const YEARS = crypto.randomUUID();
  const SUM = crypto.randomUUID();

  const documentsReading = (value: string): Record<string, SectionDoc> => ({
    [sectionId({ kind: 'settings' })]: {},
    [sectionId({ kind: 'stageOrder' })]: { stages: [STAGE] },
    [sectionId({ kind: 'codebookNode', typeId: PERSON })]: nodeType('Person'),
    [PLACE_SECTION]: {
      ...nodeType('Place'),
      variables: { [SIZE]: { name: 'size', type: 'number' } },
      dynamicAttributes: {
        [DOUBLE]: {
          name: 'double',
          type: 'number',
          value: { value: attributeName('node', SIZE) },
        },
      },
    },
    [KNOWS_SECTION]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: { [DURATION]: { name: 'duration', type: 'number' } },
      dynamicAttributes: {
        [YEARS]: {
          name: 'years',
          type: 'number',
          value: { value: attributeName('edge', DURATION) },
        },
      },
    },
    [STAGE_SECTION]: {
      id: STAGE,
      type: 'Sociogram',
      label: 'Map',
      subject: { entity: 'node', types: [PERSON] },
      layout: crypto.randomUUID(),
      background: { concentricCircles: 4 },
      functions: {
        [SUM]: { function: 'add', values: [{ value }, { number: 1 }] },
      },
      filter: {
        rules: [
          {
            type: 'function',
            id: crypto.randomUUID(),
            options: { function: SUM, operator: 'GREATER_THAN', value: 3 },
          },
        ],
      },
      prompts: [{ id: crypto.randomUUID(), text: { en: 'Place them' } }],
    },
  });

  const READ = {
    sectionId: STAGE_SECTION,
    path: ['functions', SUM, 'values', 0, 'value'],
  };

  // The test of `collectEntityTypeUses` has the dynamic attributes too.
  it.each([
    ['an attribute of a node type', 'node', PLACE, attributeName('node', SIZE)],
    [
      'an attribute of an edge type',
      'edge',
      KNOWS,
      attributeName('edge', DURATION),
    ],
  ] as const)(
    'reports %s when the type is deleted',
    (_, entity, typeId, value) => {
      const documents = documentsReading(value);
      const stage = structuredClone(documents[STAGE_SECTION]);

      const { rewritten, remaining } = deleteType(documents, entity, typeId);

      expect(remaining).toEqual([READ]);
      expect(rewritten.size).toBe(0);
      expect(documents[STAGE_SECTION]).toEqual(stage);
    },
  );

  it.each([
    [
      'of another node type',
      { entity: 'node', type: PLACE },
      PLACE_SECTION,
      SIZE,
      attributeName('node', SIZE),
    ],
    [
      'of an edge type',
      { entity: 'edge', type: KNOWS },
      KNOWS_SECTION,
      DURATION,
      attributeName('edge', DURATION),
    ],
  ] as const)(
    'reports an attribute %s when the attribute is deleted',
    (_, subject, section, variableId, value) => {
      const documents = documentsReading(value);
      expect(
        variableReferences(assembledProtocol(documents), subject, variableId),
      ).toContainEqual(READ);
      documents[section] = {
        ...documents[section],
        variables: {},
        dynamicAttributes: {},
      };

      const { remaining } = sweepReferences(documents, (current) =>
        variableReferences(assembledProtocol(current), subject, variableId),
      );

      expect(remaining).toEqual([READ]);
    },
  );
});
