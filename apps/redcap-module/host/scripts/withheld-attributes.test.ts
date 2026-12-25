/*
 * The export page leaves out the attributes that REDCap withholds from the
 * user, the dynamic attributes that would be worked out without them, and the
 * values of both in the Labels of the nodes
 * (host/src/exportPage/withheldAttributes.ts).
 *
 *   node --test host/scripts/withheld-attributes.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ProtocolExportInput } from '@codaco/network-exporters/input';
import {
  dynamicValueNameFor,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import {
  withoutTodaysDate,
  withoutWithheldAttributes,
} from '../src/exportPage/withheldAttributes.ts';
import { buildPlan } from '../src/redcap/perTypeInstruments.ts';

type Codebook = ProtocolExportInput['codebook'];

/** An id that a test can name. */
const id = (index: number) =>
  `7f3c1a52-0d4e-4b8a-9c21-${String(index).padStart(12, '0')}`;

const PERSON = id(1);
const PLACE = id(2);
const KNOWS = id(3);
const LIVES_WITH = id(4);

const NAME = id(11);
const PHONE = id(12);
const BORN = id(13);
const EGO_AGE = id(14);

const HAS_PHONE = id(21);
const SHOWN_NAME = id(22);
const FOUND = id(23);
const FOUND_AGAIN = id(24);
const REACHABLE = id(25);
const PERSON_AGE = id(26);
const POSITION = id(27);
const KNOWS_SOMEONE = id(28);
const ADULT = id(29);
const PEOPLE = id(30);
const PLACES = id(31);
const DAY = id(32);

const has = (attribute: string) => ({
  about: 'node',
  rules: [
    {
      type: 'node',
      id: id(900),
      options: { type: PERSON, attribute, operator: 'EXISTS' },
    },
  ],
});
const nodeAttribute = (variableId: string) => ({
  value: dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId }),
});
const result = (functionId: string) => ({
  value: dynamicValueNameFor({ kind: 'function', id: functionId }),
});

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stored codebook, whose attribute references have no brand
const codebook = {
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      label: { en: 'Person' },
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [PHONE]: { name: 'phone', type: 'text' },
        [BORN]: { name: 'born', type: 'datetime' },
      },
      dynamicAttributes: {
        // Only tests whether the answer exists.
        [HAS_PHONE]: {
          name: 'has_phone',
          type: 'boolean',
          conditionId: id(41),
        },
        [SHOWN_NAME]: {
          name: 'shown_name',
          type: 'text',
          value: nodeAttribute(NAME),
        },
        // Find attribute looks for "phone", then for "name".
        [FOUND]: { name: 'found', type: 'text', value: result(id(51)) },
        // Reads the phone number through another dynamic attribute.
        [FOUND_AGAIN]: {
          name: 'found_again',
          type: 'text',
          value: {
            value: dynamicValueNameFor({
              kind: 'dynamicAttribute',
              role: 'node',
              id: FOUND,
            }),
          },
        },
        // Reads it through a rule about another dynamic attribute.
        [REACHABLE]: {
          name: 'reachable',
          type: 'boolean',
          conditionId: id(42),
        },
        [PERSON_AGE]: { name: 'age', type: 'number', value: result(id(52)) },
        [POSITION]: { name: 'position', type: 'number', value: result(id(53)) },
        [KNOWS_SOMEONE]: {
          name: 'knows_someone',
          type: 'boolean',
          conditionId: id(43),
        },
      },
      conditions: {
        [id(41)]: has(PHONE),
        [id(42)]: has(HAS_PHONE),
        [id(43)]: {
          about: 'node',
          rules: [
            {
              type: 'edge',
              id: id(901),
              options: { type: KNOWS, operator: 'EXISTS' },
            },
          ],
        },
      },
      functions: {
        [id(51)]: {
          function: 'findAttribute',
          about: 'node',
          search: { text: 'phone' },
        },
        [id(52)]: { function: 'yearsSince', date: nodeAttribute(BORN) },
        [id(53)]: { function: 'nodeNumber', about: 'node' },
      },
    },
    [PLACE]: {
      name: 'Place',
      color: 'node-color-seq-2',
      shape: { default: 'circle' },
      label: { en: 'Place' },
    },
  },
  edge: {
    [KNOWS]: { name: 'Knows', color: 'edge-color-seq-1' },
    [LIVES_WITH]: { name: 'Lives with', color: 'edge-color-seq-2' },
  },
  ego: {
    variables: { [EGO_AGE]: { name: 'age', type: 'number' } },
    dynamicAttributes: {
      [ADULT]: { name: 'adult', type: 'boolean', conditionId: id(44) },
    },
    conditions: {
      [id(44)]: {
        rules: [
          {
            type: 'ego',
            id: id(902),
            options: {
              attribute: EGO_AGE,
              operator: 'GREATER_THAN',
              value: 17,
            },
          },
        ],
      },
    },
  },
  interview: {
    dynamicAttributes: {
      [PEOPLE]: { name: 'people', type: 'number', value: result(id(54)) },
      [PLACES]: { name: 'places', type: 'number', value: result(id(55)) },
      [DAY]: { name: 'day', type: 'datetime', value: result(id(56)) },
    },
    functions: {
      [id(54)]: { function: 'numberOfNodes', nodeType: PERSON },
      [id(55)]: { function: 'numberOfNodes', nodeType: PLACE },
      [id(56)]: { function: 'today' },
    },
  },
} as unknown as Codebook;

const plan = buildPlan(
  { name: 'Study', codebook, stages: [] },
  {
    hostInstrument: 'interview',
  },
);

const entityOf = (typeId: string | undefined) => {
  const entity = plan.entities.find((each) => each.typeId === typeId);
  if (entity === undefined) throw new Error(`No plan for ${typeId}`);
  return entity;
};
const fieldOf = (typeId: string | undefined, variableId: string) => {
  const variable = entityOf(typeId).variables.find(
    (each) => each.variableId === variableId,
  );
  if (variable === undefined) throw new Error(`No field for ${variableId}`);
  return variable.field;
};

const namesIn = (from: Codebook) => ({
  person: [
    ...Object.values(from.node?.[PERSON]?.variables ?? {}),
    ...Object.values(from.node?.[PERSON]?.dynamicAttributes ?? {}),
  ].map(({ name }) => name),
  ego: [
    ...Object.values(from.ego?.variables ?? {}),
    ...Object.values(from.ego?.dynamicAttributes ?? {}),
  ].map(({ name }) => name),
  interview: Object.values(from.interview?.dynamicAttributes ?? {}).map(
    ({ name }) => name,
  ),
});

const everything = {
  person: [
    'name',
    'phone',
    'born',
    'has_phone',
    'shown_name',
    'found',
    'found_again',
    'reachable',
    'age',
    'position',
    'knows_someone',
  ],
  ego: ['age', 'adult'],
  interview: ['people', 'places', 'day'],
};

test('a user with full export rights is given everything', () => {
  const kept = withoutWithheldAttributes(codebook, plan.entities, {
    removedFields: [],
    withheldInstruments: [],
  });
  assert.deepEqual(kept.withheld, []);
  assert.deepEqual(namesIn(kept.codebook), everything);
});

test('a withheld attribute is left out with each dynamic attribute that reads it', () => {
  const before = structuredClone(codebook);
  const { codebook: kept, withheld } = withoutWithheldAttributes(
    codebook,
    plan.entities,
    { removedFields: [fieldOf(PERSON, PHONE)], withheldInstruments: [] },
  );
  assert.deepEqual(namesIn(kept), {
    ...everything,
    person: ['name', 'born', 'shown_name', 'age', 'position', 'knows_someone'],
  });
  assert.deepEqual(withheld, [
    'Person.phone',
    'Person.has_phone',
    'Person.found',
    'Person.found_again',
    'Person.reachable',
  ]);
  // The protocol's own codebook is not changed.
  assert.deepEqual(codebook, before);
});

test("the participant's attributes are not taken for those of a node type", () => {
  const { codebook: kept, withheld } = withoutWithheldAttributes(
    codebook,
    plan.entities,
    { removedFields: [fieldOf(undefined, EGO_AGE)], withheldInstruments: [] },
  );
  assert.deepEqual(namesIn(kept), { ...everything, ego: [] });
  assert.deepEqual(withheld, ['Ego.age', 'Ego.adult']);
});

test('dynamic attributes that count nodes or ask about edges are left out when the nodes are withheld', () => {
  const places = withoutWithheldAttributes(codebook, plan.entities, {
    removedFields: [],
    withheldInstruments: [entityOf(PLACE).instrument],
  });
  assert.deepEqual(places.withheld, [
    'Person.knows_someone',
    'Interview.places',
  ]);
  const people = withoutWithheldAttributes(codebook, plan.entities, {
    removedFields: [],
    withheldInstruments: [entityOf(PERSON).instrument],
  });
  assert.deepEqual(people.withheld, [
    'Person.position',
    'Person.knows_someone',
    'Interview.people',
  ]);
});

test('a withheld edge type leaves out only the dynamic attributes that ask about its edges', () => {
  const withheldWith = (from: Codebook, edgeType: string) =>
    withoutWithheldAttributes(from, plan.entities, {
      removedFields: [],
      withheldInstruments: [entityOf(edgeType).instrument],
    }).withheld;
  assert.deepEqual(withheldWith(codebook, KNOWS), ['Person.knows_someone']);
  assert.deepEqual(withheldWith(codebook, LIVES_WITH), []);

  // A rule about edges of any type.
  const anyEdge = structuredClone(codebook);
  const rule = anyEdge.node?.[PERSON]?.conditions?.[id(43)]?.rules[0];
  if (rule?.type !== 'edge') throw new Error('No rule about edges');
  rule.options = { operator: 'EXISTS' };
  assert.deepEqual(withheldWith(anyEdge, LIVES_WITH), ['Person.knows_someone']);
});

test("dynamic attributes that read today's date are left out when dates are withheld", () => {
  const { codebook: kept, withheld } = withoutTodaysDate(codebook);
  assert.deepEqual(withheld, ['Person.age', 'Interview.day']);
  assert.deepEqual(namesIn(kept), {
    ...everything,
    person: everything.person.filter((name) => name !== 'age'),
    interview: ['people', 'places'],
  });
});

/** The codebook, with `message` as the English Label of Person. */
const labelled = (message: string): Codebook => {
  const from = structuredClone(codebook);
  const person = from.node?.[PERSON];
  if (person === undefined) throw new Error('No Person');
  person.label = { en: message };
  return from;
};
const labelIn = (from: Codebook) => from.node?.[PERSON]?.label?.en;
const shown = (parsed: Parameters<typeof dynamicValueNameFor>[0]) =>
  `{${dynamicValueNameFor(parsed)}}`;
const cases = (conditionId: string, met: string, otherwise: string) =>
  `{${dynamicValueNameFor({ kind: 'condition', conditionId })}, select, true {${met}} other {${otherwise}}}`;

const showsName = shown({ kind: 'attribute', role: 'node', variableId: NAME });
const showsPhone = shown({
  kind: 'attribute',
  role: 'node',
  variableId: PHONE,
});

test("a Label shows nothing in place of a value that reads today's date when dates are withheld", () => {
  const labelWithout = (message: string) =>
    labelIn(withoutTodaysDate(labelled(message)).codebook);
  const showsAge = shown({ kind: 'function', id: id(52) });
  const showsAgeAttribute = shown({
    kind: 'dynamicAttribute',
    role: 'node',
    id: PERSON_AGE,
  });
  const showsDay = shown({ kind: 'interviewDynamicAttribute', id: DAY });
  assert.equal(
    labelWithout(
      `${showsName} (${showsAge}, ${showsAgeAttribute}, ${showsDay})`,
    ),
    `${showsName} (, , )`,
  );
  // Conditional text that a withheld value would choose shows none of its cases.
  const from = labelled(`${showsName}${cases(id(45), ' adult', ' child')}`);
  const conditions = from.node?.[PERSON]?.conditions;
  if (conditions === undefined) throw new Error('No conditions');
  conditions[id(45)] = {
    rules: [
      {
        type: 'function',
        id: id(903),
        options: { function: id(52), operator: 'GREATER_THAN', value: 17 },
      },
    ],
  };
  assert.equal(labelIn(withoutTodaysDate(from).codebook), showsName);
});

test('a Label shows nothing in place of an answer or a count that is withheld', () => {
  const showsPlaces = shown({ kind: 'interviewDynamicAttribute', id: PLACES });
  const message = [
    showsName,
    showsPhone,
    shown({ kind: 'dynamicAttribute', role: 'node', id: FOUND_AGAIN }),
    cases(id(41), 'has a phone', 'has no phone'),
    // Tests a dynamic attribute that is itself left out.
    cases(id(42), 'reachable', 'not reachable'),
    showsPlaces,
  ].join(' / ');
  const labelWith = (
    withheld: Parameters<typeof withoutWithheldAttributes>[2],
  ) =>
    labelIn(
      withoutWithheldAttributes(labelled(message), plan.entities, withheld)
        .codebook,
    );
  assert.equal(
    labelWith({ removedFields: [], withheldInstruments: [] }),
    message,
  );
  assert.equal(
    labelWith({
      removedFields: [fieldOf(PERSON, PHONE)],
      withheldInstruments: [],
    }),
    `${showsName} /  /  /  /  / ${showsPlaces}`,
  );
  assert.equal(
    labelWith({
      removedFields: [],
      withheldInstruments: [entityOf(PLACE).instrument],
    }),
    message.slice(0, -showsPlaces.length),
  );
});

test('the starting Label looks among the attributes that are exported', () => {
  const from = structuredClone(codebook);
  const person = from.node?.[PERSON];
  if (from.node === undefined || person === undefined) {
    throw new Error('No Person');
  }
  from.node[PERSON] = withDefaultNodeLabel(person);
  const starting = labelIn(from);
  const { codebook: kept } = withoutWithheldAttributes(from, plan.entities, {
    removedFields: [fieldOf(PERSON, NAME)],
    withheldInstruments: [],
  });
  // With no name to find, it shows the number of the node.
  assert.equal(labelIn(kept), starting);
  assert.equal(kept.node?.[PERSON]?.variables?.[NAME], undefined);
});
