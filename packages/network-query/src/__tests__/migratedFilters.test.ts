import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  createProtocolObjectId,
  type Filter,
  migrateProtocol,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type NcNode,
} from '@codaco/shared-consts';

import filter from '../filter.ts';
import { networkPanelNodes } from '../panelNodes.ts';
import { isStageSkipped } from '../skipLogic.ts';
import { readsOf } from './helpers.ts';

/**
 * What a participant sees through a filter or skip logic before and after the
 * migration from schema 8 to 9 removes rules from it: each schema 8 rule set
 * is migrated, and both versions are evaluated against the same interview.
 *
 * Schema 8's interview, which these tests evaluate with this package:
 * - ignored rules about the participant in a filter. Its `filter` dropped them
 *   before the join (`isNetworkRunner`, at `@codaco/interviewer@8.5.2`), but
 *   its skip logic checked them;
 * - compared an encrypted attribute's ciphertext, because rules are checked
 *   without the participant's passphrase.
 *
 * Where the two differ, the schema 9 result is the one that was ruled on
 * 21 Dec 2026 and is stated in the migration notes: a filter or skip logic
 * left with no rules is removed, whatever its join, and a side panel that
 * lists the interview's network keeps, and now checks, its rules about the
 * participant.
 */

const CIPHERTEXT = 'U2FsdGVkX1+notTheAnswer';

// A schema 8 rule has the shape that this package reads, naming each type
// and attribute by the id that the schema 8 codebook gave it.
type Rule = Filter['rules'][number];
type Operator = Extract<Rule['options'], { attribute: unknown }>['operator'];
type Schema8Filter = Filter;

const nodeRule = (
  attribute: string,
  operator: Operator,
  value: string | number,
): Rule => ({
  id: createProtocolObjectId(),
  type: 'node',
  options: {
    type: 'person',
    attribute: asEntityAttributeReference(attribute),
    operator,
    value,
  },
});
const encryptedIs = nodeRule('name', 'EXACTLY', 'Alice');
const encryptedIsAlso = nodeRule('name', 'EXACTLY', 'Bob');
const encryptedIsNot = nodeRule('name', 'NOT', 'Alice');
const olderThan30 = nodeRule('age', 'GREATER_THAN', 30);
const egoRule: Rule = {
  id: createProtocolObjectId(),
  type: 'ego',
  options: {
    attribute: asEntityAttributeReference('egoAge'),
    operator: 'GREATER_THAN',
    value: 18,
  },
};

const filterCases: {
  name: string;
  filter: Schema8Filter;
  schema8: string[];
  schema9: string[];
}[] = [
  {
    name: 'no join, one rule comparing an encrypted attribute',
    filter: { rules: [encryptedIs] },
    schema8: [],
    schema9: ['a', 'b'],
  },
  {
    name: 'OR, two rules comparing an encrypted attribute',
    filter: { join: 'OR', rules: [encryptedIs, encryptedIsAlso] },
    schema8: [],
    schema9: ['a', 'b'],
  },
  {
    name: 'OR, an encrypted comparison and another rule',
    filter: { join: 'OR', rules: [encryptedIs, olderThan30] },
    schema8: ['b'],
    schema9: ['b'],
  },
  {
    name: 'AND, an encrypted "is not" and another rule',
    filter: { join: 'AND', rules: [encryptedIsNot, olderThan30] },
    schema8: ['b'],
    schema9: ['b'],
  },
  {
    name: 'OR, an encrypted "is not" and another rule',
    filter: { join: 'OR', rules: [encryptedIsNot, olderThan30] },
    schema8: ['a', 'b'],
    schema9: ['b'],
  },
  {
    name: 'AND, an encrypted "is" and another rule',
    filter: { join: 'AND', rules: [encryptedIs, olderThan30] },
    schema8: [],
    schema9: ['b'],
  },
  {
    name: 'no join, only a rule about the participant',
    filter: { rules: [egoRule] },
    schema8: [],
    schema9: ['a', 'b'],
  },
  {
    name: 'AND, only a rule about the participant',
    filter: { join: 'AND', rules: [egoRule] },
    schema8: ['a', 'b'],
    schema9: ['a', 'b'],
  },
  {
    name: 'OR, a rule about the participant and another rule',
    filter: { join: 'OR', rules: [egoRule, olderThan30] },
    schema8: ['b'],
    schema9: ['b'],
  },
  {
    name: 'AND, a rule about the participant and another rule',
    filter: { join: 'AND', rules: [egoRule, olderThan30] },
    schema8: ['b'],
    schema9: ['b'],
  },
];

const skipLogicCases: {
  name: string;
  skipLogic: { action: 'SHOW' | 'SKIP'; filter: Schema8Filter };
  schema8Skipped: boolean;
}[] = [
  {
    name: 'SHOW when an encrypted attribute is a value',
    skipLogic: { action: 'SHOW', filter: { rules: [encryptedIs] } },
    schema8Skipped: true,
  },
  {
    name: 'SKIP when an encrypted attribute is not a value (AND)',
    skipLogic: {
      action: 'SKIP',
      filter: { join: 'AND', rules: [encryptedIsNot] },
    },
    schema8Skipped: true,
  },
];

const panelCases: {
  name: string;
  filter: Schema8Filter;
  schema8: string[];
  schema9: string[];
}[] = [
  {
    name: 'no join, only a rule about the participant',
    filter: { rules: [egoRule] },
    schema8: [],
    schema9: ['a', 'b'],
  },
  {
    name: 'OR, a rule about the participant and another rule',
    filter: { join: 'OR', rules: [egoRule, olderThan30] },
    schema8: ['b'],
    schema9: ['a', 'b'],
  },
];

const sociogram = (id: string, extra: Record<string, unknown>) => ({
  id,
  type: 'Sociogram',
  label: id,
  subject: { entity: 'node', type: 'person' },
  background: { concentricCircles: 4 },
  prompts: [
    {
      id: `${id}-prompt`,
      text: 'Place them',
      layout: { layoutVariable: 'position' },
    },
  ],
  ...extra,
});

const nameGenerator = (id: string, panelFilter: Schema8Filter) => ({
  id,
  type: 'NameGenerator',
  label: id,
  subject: { entity: 'node', type: 'person' },
  form: {
    title: 'Add a person',
    fields: [{ variable: 'age', prompt: 'Age?' }],
  },
  prompts: [{ id: `${id}-prompt`, text: 'Who else?' }],
  panels: [
    {
      id: `${id}-panel`,
      title: 'People named before',
      dataSource: 'existing',
      filter: panelFilter,
    },
  ],
});

const schema8Protocol = {
  name: 'Rules removed by the migration',
  schemaVersion: 8,
  experiments: { encryptedVariables: true },
  codebook: {
    ego: { variables: { egoAge: { name: 'EgoAge', type: 'number' } } },
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          name: { name: 'Name', type: 'text', encrypted: true },
          age: { name: 'Age', type: 'number', component: 'Number' },
          position: { name: 'Position', type: 'layout' },
        },
      },
    },
    edge: {},
  },
  assetManifest: {},
  stages: [
    ...filterCases.map((testCase, index) =>
      sociogram(`filter-${index}`, { filter: testCase.filter }),
    ),
    ...skipLogicCases.map((testCase, index) =>
      sociogram(`skip-${index}`, { skipLogic: testCase.skipLogic }),
    ),
    ...panelCases.map((testCase, index) =>
      nameGenerator(`panel-${index}`, testCase.filter),
    ),
  ],
};

const migrated = migrateProtocol(structuredClone(schema8Protocol), 9);

const stageLabeled = (label: string) => {
  const stage = migrated.stages.find(
    (candidate) => 'label' in candidate && candidate.label === label,
  );
  if (stage === undefined) throw new Error(`No migrated stage ${label}`);
  return stage;
};

const [personType, person] =
  Object.entries(migrated.codebook.node ?? {})[0] ?? [];
if (personType === undefined || person === undefined) {
  throw new Error('Expected the migrated Person type');
}
const attributeNamed = (
  variables: Record<string, { name: string }> | undefined,
  name: string,
) => {
  const entry = Object.entries(variables ?? {}).find(
    ([, variable]) => variable.name === name,
  );
  if (entry === undefined) throw new Error(`No migrated attribute ${name}`);
  return entry[0];
};
const nameId = attributeNamed(person.variables, 'Name');
const ageId = attributeNamed(person.variables, 'Age');
const egoAgeId = attributeNamed(migrated.codebook.ego?.variables, 'EgoAge');

// The same interview under each schema: two people whose names are stored
// encrypted, aged 20 and 40, and a participant aged 50.
const interview = (
  type: string,
  keys: { name: string; age: string; egoAge: string },
): NcNetwork => {
  const node = (id: string, age: number): NcNode => ({
    [entityPrimaryKeyProperty]: id,
    type,
    promptIDs: [],
    [entityAttributesProperty]: { [keys.name]: CIPHERTEXT, [keys.age]: age },
  });
  return {
    nodes: [node('a', 20), node('b', 40)],
    edges: [],
    ego: {
      [entityPrimaryKeyProperty]: 'ego',
      [entityAttributesProperty]: { [keys.egoAge]: 50 },
    },
  };
};
const schema8Interview = interview('person', {
  name: 'name',
  age: 'age',
  egoAge: 'egoAge',
});
const schema9Interview = interview(personType, {
  name: nameId,
  age: ageId,
  egoAge: egoAgeId,
});

// Schema 8's filter, which ignored rules about the participant.
const schema8Filter = (schema8: Schema8Filter): Filter => ({
  ...schema8,
  rules: schema8.rules.filter((rule) => rule.type !== 'ego'),
});

const ids = (nodes: readonly NcNode[]) =>
  nodes.map((node) => node[entityPrimaryKeyProperty]);

const listed = (stageFilter: Filter | undefined, network: NcNetwork) =>
  ids(
    stageFilter === undefined
      ? network.nodes
      : filter(stageFilter, readsOf(network))(network).nodes,
  );

const filterOf = (
  stage: (typeof migrated.stages)[number],
): Filter | undefined => ('filter' in stage ? stage.filter : undefined);

describe('filters migrated from schema 8 to 9', () => {
  it.each(filterCases.map((testCase, index) => ({ ...testCase, index })))(
    'stage filter: $name',
    ({ filter: schema8, schema8: before, schema9: after, index }) => {
      expect(listed(schema8Filter(schema8), schema8Interview)).toEqual(before);
      const stage = stageLabeled(`filter-${index}`);
      expect(listed(filterOf(stage), schema9Interview)).toEqual(after);
    },
  );

  it.each(skipLogicCases.map((testCase, index) => ({ ...testCase, index })))(
    'skip logic: $name',
    ({ skipLogic, schema8Skipped, index }) => {
      expect(isStageSkipped(skipLogic, readsOf(schema8Interview))).toBe(
        schema8Skipped,
      );
      // Its only rule is removed, so the skip logic goes and the stage is
      // always shown.
      expect(stageLabeled(`skip-${index}`)).not.toHaveProperty('skipLogic');
    },
  );

  it.each(panelCases.map((testCase, index) => ({ ...testCase, index })))(
    'side panel listing the interview network: $name',
    ({ filter: schema8, schema8: before, schema9: after, index }) => {
      expect(
        ids(
          networkPanelNodes(
            schema8Interview,
            null,
            schema8Filter(schema8),
            readsOf(schema8Interview),
          ),
        ),
      ).toEqual(before);
      const stage = stageLabeled(`panel-${index}`);
      const panel =
        'panels' in stage && Array.isArray(stage.panels)
          ? stage.panels[0]
          : undefined;
      expect(
        ids(
          networkPanelNodes(
            schema9Interview,
            null,
            panel?.filter,
            readsOf(schema9Interview),
          ),
        ),
      ).toEqual(after);
    },
  );
});
