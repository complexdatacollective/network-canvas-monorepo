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
  createInterviewReads,
  dynamicAttributeReading,
} from '@codaco/network-query/label-reading';
import {
  deterministicProtocolObjectId,
  dynamicValueNameFor,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  dynamicAttributeName,
  functionName,
} from '@codaco/protocol-validation/testing';

import { supplementFromFile } from '../src/exportPage/supplementFromFile.ts';
import {
  interviewDateWithheld,
  mayLackEncryptedAnswers,
  withoutEncryptedAnswers,
  withoutStandIns,
  withoutWithheldAttributes,
} from '../src/exportPage/withheldAttributes.ts';
import {
  buildPlan,
  perTypeInstruments,
} from '../src/redcap/perTypeInstruments.ts';
import { rowsToNetwork } from '../src/redcap/rowsToNetwork.ts';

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
const FRIENDS = id(33);
const WELL_KNOWN = id(34);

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
  value: attributeName('node', variableId),
});
const result = (functionId: string) => ({
  value: functionName(functionId),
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
            value: dynamicAttributeName('node', FOUND),
          },
        },
        // Reads it through a rule about another dynamic attribute.
        [REACHABLE]: {
          name: 'reachable',
          type: 'boolean',
          conditionId: id(42),
        },
        [PERSON_AGE]: { name: 'age', type: 'number', value: result(id(52)) },
        [POSITION]: {
          name: 'position',
          type: 'number',
          value: { value: 'node_number' },
        },
        [KNOWS_SOMEONE]: {
          name: 'knows_someone',
          type: 'boolean',
          conditionId: id(43),
        },
        [FRIENDS]: { name: 'friends', type: 'number', value: result(id(57)) },
        // Compares that number with the other people's.
        [WELL_KNOWN]: {
          name: 'well_known',
          type: 'boolean',
          conditionId: id(46),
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
        [id(46)]: {
          rules: [
            {
              type: 'function',
              id: id(904),
              options: { function: id(57), operator: 'MOST' },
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
        [id(57)]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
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
      [DAY]: { name: 'day', type: 'datetime', value: { value: 'today' } },
    },
    functions: {
      [id(54)]: { function: 'numberOfNodes', nodeType: PERSON },
      [id(55)]: { function: 'numberOfNodes', nodeType: PLACE },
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
    'friends',
    'well_known',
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
    person: [
      'name',
      'born',
      'shown_name',
      'age',
      'position',
      'knows_someone',
      'friends',
      'well_known',
    ],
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
    'Person.friends',
    'Person.well_known',
    'Interview.places',
  ]);
  const people = withoutWithheldAttributes(codebook, plan.entities, {
    removedFields: [],
    withheldInstruments: [entityOf(PERSON).instrument],
  });
  assert.deepEqual(people.withheld, [
    'Person.position',
    'Person.knows_someone',
    'Person.friends',
    'Person.well_known',
    'Interview.people',
  ]);
});

test('a withheld edge type leaves out only the dynamic attributes that ask about its edges', () => {
  const withheldWith = (from: Codebook, edgeType: string) =>
    withoutWithheldAttributes(from, plan.entities, {
      removedFields: [],
      withheldInstruments: [entityOf(edgeType).instrument],
    }).withheld;
  assert.deepEqual(withheldWith(codebook, KNOWS), [
    'Person.knows_someone',
    'Person.friends',
    'Person.well_known',
  ]);
  assert.deepEqual(withheldWith(codebook, LIVES_WITH), []);

  // A rule about edges of any type.
  const anyEdge = structuredClone(codebook);
  const rule = anyEdge.node?.[PERSON]?.conditions?.[id(43)]?.rules[0];
  if (rule?.type !== 'edge') throw new Error('No rule about edges');
  rule.options = { operator: 'EXISTS' };
  assert.deepEqual(withheldWith(anyEdge, LIVES_WITH), ['Person.knows_someone']);

  // A function that counts edges of any type.
  const countsAny = structuredClone(codebook);
  const functions = countsAny.node?.[PERSON]?.functions;
  if (functions === undefined) throw new Error('No functions');
  functions[id(57)] = { function: 'numberOfEdges', about: 'node' };
  assert.deepEqual(withheldWith(countsAny, LIVES_WITH), [
    'Person.friends',
    'Person.well_known',
  ]);
});

test("dynamic attributes that read today's date are left out when dates are withheld", () => {
  const { codebook: kept, withheld } = withoutStandIns(codebook, ['today']);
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
  `{${conditionName(conditionId)}, select, true {${met}} other {${otherwise}}}`;

const showsName = shown({ kind: 'attribute', role: 'node', variableId: NAME });
const showsPhone = shown({
  kind: 'attribute',
  role: 'node',
  variableId: PHONE,
});

test("a Label shows nothing in place of a value that reads today's date when dates are withheld", () => {
  const labelWithout = (message: string) =>
    labelIn(withoutStandIns(labelled(message), ['today']).codebook);
  const showsAge = shown({ kind: 'function', id: id(52) });
  const showsAgeAttribute = shown({
    kind: 'dynamicAttribute',
    role: 'node',
    id: PERSON_AGE,
  });
  const showsDay = shown({ kind: 'interviewDynamicAttribute', id: DAY });
  assert.equal(
    labelWithout(
      `${showsName} (${showsAge}, ${showsAgeAttribute}, ${showsDay}, {today})`,
    ),
    `${showsName} (, , , )`,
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
  assert.equal(labelIn(withoutStandIns(from, ['today']).codebook), showsName);
});

test('what reads the interview ID is left out when the ID is withheld', () => {
  const [SHOWN_ID, PILOT] = [id(35), id(36)];
  const comparesId = {
    rules: [
      {
        type: 'contextual' as const,
        id: deterministicProtocolObjectId(id(904))('interview ID rule'),
        options: {
          attribute: 'interviewId' as const,
          operator: 'CONTAINS' as const,
          value: '^pilot',
        },
      },
    ],
  };
  const from = labelled(
    `${showsName} ({interviewId}, ${shown({ kind: 'interviewDynamicAttribute', id: SHOWN_ID })})${cases(id(47), ' in the pilot', '')} {protocolName}`,
  );
  const person = from.node?.[PERSON];
  if (person?.conditions === undefined || from.interview === undefined)
    throw new Error('No definitions');
  person.conditions[id(47)] = comparesId;
  from.interview.conditions = { [id(48)]: comparesId };
  from.interview.dynamicAttributes = {
    ...from.interview.dynamicAttributes,
    [SHOWN_ID]: {
      name: 'shown_id',
      type: 'text',
      value: { value: 'interviewId' },
    },
    [PILOT]: { name: 'pilot', type: 'boolean', conditionId: id(48) },
  };
  const { codebook: kept, withheld } = withoutStandIns(from, ['interviewId']);
  assert.deepEqual(withheld, ['Interview.shown_id', 'Interview.pilot']);
  assert.deepEqual(namesIn(kept), everything);
  assert.equal(labelIn(kept), `${showsName} (, ) {protocolName}`);
  assert.deepEqual(
    withoutStandIns(from, ['today', 'interviewId']).withheld.toSorted(),
    ['Interview.day', 'Interview.pilot', 'Interview.shown_id', 'Person.age'],
  );
});

test('a Label shows nothing in place of an answer or a count that is withheld', () => {
  const showsPlaces = shown({ kind: 'interviewDynamicAttribute', id: PLACES });
  // The number of edges itself, and conditional text that compares it.
  const showsEdges = shown({ kind: 'function', id: id(57) });
  const comparesEdges = cases(id(46), 'well known', 'not well known');
  const message = [
    showsName,
    showsPhone,
    shown({ kind: 'dynamicAttribute', role: 'node', id: FOUND_AGAIN }),
    cases(id(41), 'has a phone', 'has no phone'),
    // Tests a dynamic attribute that is itself left out.
    cases(id(42), 'reachable', 'not reachable'),
    showsEdges,
    comparesEdges,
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
    `${showsName} /  /  /  /  / ${showsEdges} / ${comparesEdges} / ${showsPlaces}`,
  );
  assert.equal(
    labelWith({
      removedFields: [],
      withheldInstruments: [entityOf(PLACE).instrument],
    }),
    message.replace(
      `${showsEdges} / ${comparesEdges} / ${showsPlaces}`,
      ' /  / ',
    ),
  );
  assert.equal(
    labelWith({
      removedFields: [],
      withheldInstruments: [entityOf(KNOWS).instrument],
    }),
    message.replace(`${showsEdges} / ${comparesEdges}`, ' / '),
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

test("today's date is withheld when the date that it would be is missing", () => {
  const started = '2026-03-01T10:00:00Z';
  const finished = '2026-03-09T10:00:00Z';
  const removedFields = ['nc_finished'];
  const withheld = (
    given: Partial<Parameters<typeof interviewDateWithheld>[0]>,
  ) =>
    interviewDateWithheld({
      started,
      finished: undefined,
      status: '2',
      removedFields: [],
      ...given,
    });
  assert.equal(withheld({ finished }), false);
  assert.equal(withheld({ started: undefined, finished }), true);
  assert.equal(withheld({ removedFields }), true);
  // Finished, without a finish date.
  assert.equal(withheld({}), true);
  // An unfinished interview has its start date, also when REDCap withholds
  // the field of the finish date that it does not have.
  assert.equal(withheld({ status: '1' }), false);
  assert.equal(withheld({ status: '1', removedFields }), false);
  // Whether the interview is finished is withheld too.
  assert.equal(withheld({ status: undefined, removedFields }), true);
  assert.equal(withheld({ status: undefined }), false);
});

/** The codebook with an encrypted phone number, and `message` as the Label. */
const encrypting = (message: string): Codebook => {
  const from = labelled(message);
  const phone = from.node?.[PERSON]?.variables?.[PHONE];
  if (phone?.type !== 'text') throw new Error('No phone');
  phone.encrypted = true;
  return from;
};

const secured = { iv: [4, 5, 6] };
/** What the network file contains: Ada's phone number is encrypted. */
const recorded = {
  ego: { _uid: 'ego', attributes: {} },
  nodes: [
    {
      _uid: 'ada',
      type: PERSON,
      attributes: { [PHONE]: [1, 2, 3], [NAME]: 'Ada' },
      _secureAttributes: { [PHONE]: secured },
    },
    { _uid: 'ben', type: PERSON, attributes: { [NAME]: 'Ben' } },
  ],
  edges: [],
};

/** `recorded` as it is rebuilt from the fields that the module writes. */
const rebuiltFrom = (from: Codebook, edited?: { phone: string }) => {
  const { rows } = perTypeInstruments.records(
    { name: 'Study', codebook: from, stages: [] },
    recorded,
    { hostInstrument: 'interview', recordIdField: 'record_id', record: '1' },
  );
  const field = fieldOf(PERSON, PHONE);
  return rowsToNetwork(
    plan,
    rows.map((row) =>
      edited && row.redcap_repeat_instance === '1' && field in row
        ? { ...row, [field]: edited.phone }
        : row,
    ),
    '1',
  ).network;
};

/** The value of a dynamic attribute of each node, or whether it is encrypted. */
const valuesIn = (
  network: ReturnType<typeof rebuiltFrom>,
  from: Codebook,
  attribute: string,
) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as the export page passes it to the exporter
  const read = network as unknown as Parameters<
    typeof createInterviewReads
  >[0]['network'];
  const interview = createInterviewReads({
    network: read,
    codebook: from,
    today: '2026-03-09',
    interviewValues: {},
  });
  return read.nodes.map((node) => {
    const reading = dynamicAttributeReading(
      { entity: 'node', of: node },
      attribute,
      interview,
    );
    if (reading.missing) return undefined;
    return reading.encrypted === undefined ? reading.value : 'encrypted';
  });
};

test('the network file supplies the encrypted answers that the fields do not contain', () => {
  const from = encrypting(showsName);
  const rebuilt = rebuiltFrom(from);
  assert.equal(rebuilt.nodes[0]?.attributes[PHONE], undefined);
  const network = supplementFromFile(rebuilt, recorded, plan, from);
  assert.deepEqual(network.nodes, recorded.nodes);
  assert.deepEqual(valuesIn(network, from, HAS_PHONE), [true, false]);
  assert.deepEqual(valuesIn(network, from, FOUND), ['encrypted', undefined]);
});

test('a value entered in REDCap takes the place of an encrypted answer', () => {
  const from = encrypting(showsName);
  const network = supplementFromFile(
    rebuiltFrom(from, { phone: '555' }),
    recorded,
    plan,
    from,
  );
  assert.equal(network.nodes[0]?.attributes[PHONE], '555');
  assert.equal(network.nodes[0]?._secureAttributes, undefined);
});

test('an answer that is not encrypted and was cleared in REDCap stays cleared', () => {
  const from = structuredClone(codebook);
  const cleared = rebuiltFrom(from);
  delete cleared.nodes[1]?.attributes[NAME];
  const network = supplementFromFile(cleared, recorded, plan, from);
  assert.deepEqual(network.nodes[1]?.attributes, {});
});

test('without the network file, what reads an encrypted answer is left out', () => {
  const showsPosition = shown({
    kind: 'dynamicAttribute',
    role: 'node',
    id: POSITION,
  });
  const from = encrypting(
    [
      showsName,
      showsPhone,
      shown({ kind: 'dynamicAttribute', role: 'node', id: FOUND_AGAIN }),
      cases(id(41), 'has a phone', 'has no phone'),
      showsPosition,
    ].join(' / '),
  );
  const rebuilt = rebuiltFrom(from);
  assert.equal(mayLackEncryptedAnswers(rebuilt, from), true);
  const { codebook: kept, withheld, blank } = withoutEncryptedAnswers(from);
  assert.deepEqual(withheld, [
    'Person.has_phone',
    'Person.found',
    'Person.found_again',
    'Person.reachable',
  ]);
  assert.deepEqual(blank, ['Person.phone']);
  // The attribute keeps its column, in its place.
  assert.deepEqual(namesIn(kept), {
    ...everything,
    person: [
      'name',
      'phone',
      'born',
      'shown_name',
      'age',
      'position',
      'knows_someone',
      'friends',
      'well_known',
    ],
  });
  assert.deepEqual(
    kept.node?.[PERSON]?.variables,
    from.node?.[PERSON]?.variables,
  );
  assert.equal(labelIn(kept), `${showsName} /  /  /  / ${showsPosition}`);
});

test('an export is taken to lack encrypted answers only where a node has no value for one', () => {
  const from = encrypting(showsName);
  const rebuilt = rebuiltFrom(from);
  assert.equal(mayLackEncryptedAnswers(rebuilt, codebook), false);
  assert.equal(mayLackEncryptedAnswers({ nodes: [] }, from), false);
  for (const node of rebuilt.nodes) node.attributes[PHONE] = '555';
  assert.equal(mayLackEncryptedAnswers(rebuilt, from), false);
});

test('the starting Label passes over an encrypted name that the export lacks', () => {
  const from = structuredClone(codebook);
  const person = from.node?.[PERSON];
  const name = person?.variables?.[NAME];
  if (from.node === undefined || !person || name?.type !== 'text') {
    throw new Error('No Person');
  }
  name.encrypted = true;
  from.node[PERSON] = withDefaultNodeLabel(person);
  const starting = labelIn(from);
  assert.equal(labelIn(withoutEncryptedAnswers(from).codebook), starting);
});
