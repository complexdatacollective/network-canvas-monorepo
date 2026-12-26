import { describe, expect, it } from 'vitest';

import {
  type Condition,
  dynamicValueNameFor,
  type FilterRule,
  type LabelledDynamicValueRole,
  optionCaseKey,
  type ParsedDynamicValuePath,
  type SkipLogic,
  type Stage,
  type ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  interviewDynamicAttributeName,
  functionName,
} from '@codaco/protocol-validation/testing';
import type { NcNetwork, NcNode } from '@codaco/shared-consts';

import { resolveTextParts } from '../entityText.ts';
import { filteredNetwork } from '../filter.ts';
import type { InterviewReads } from '../interviewReads.ts';
import { evaluateNodeLabel } from '../label.ts';
import { logicInputsFor, readDynamicValue } from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import {
  contextualAttributeReading,
  dynamicAttributeReading,
} from '../ruleValues.ts';
import { isStageSkipped } from '../skipLogic.ts';
import type { InterviewValues, LogicSources } from '../sources.ts';
import { stageNetworkReads } from '../stageSources.ts';
import { holds, readsOf } from './helpers.ts';
import { formattersIn, testId, testTypeId, valueOf } from './textFixtures.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const TODAY = '2026-12-24';
const NUMBER = testId('dynamic number');
const STUDY = testId('dynamic study');
const LETTERS = testId('function letters');

const CODEBOOK: ValuesCodebook = {
  node: {
    [PERSON]: {
      name: 'Person',
      label: { en: 'P{node_number} of {protocolName}' },
      dynamicAttributes: {
        [NUMBER]: {
          name: 'Number',
          type: 'number',
          value: { value: 'node_number' },
        },
      },
    },
    [PLACE]: { name: 'Place' },
  },
  interview: {
    functions: {
      [LETTERS]: {
        function: 'firstLetters',
        from: { value: 'interviewId' },
        count: { number: 2 },
      },
    },
    dynamicAttributes: {
      [STUDY]: {
        name: 'Study',
        type: 'text',
        value: { value: functionName(LETTERS) },
      },
    },
  },
};

const node = (id: string, type: string): NcNode => ({
  _uid: id,
  type,
  attributes: {},
});
const NODES = [node('a', PERSON), node('b', PLACE), node('c', PERSON)];
const NETWORK: NcNetwork = {
  ego: { _uid: 'ego', attributes: {} },
  nodes: NODES,
  edges: [],
};
const VALUES: InterviewValues = {
  interviewId: 'interview-1',
  protocolName: 'Friends',
  interviewLanguage: 'es',
};
const interviewWith = (values: InterviewValues = VALUES): InterviewReads =>
  readsOf(NETWORK, CODEBOOK, undefined, TODAY, values).interview;

const ofNode = (
  attribute: 'nodeType' | 'nodeNumber',
  role: LabelledDynamicValueRole,
): ParsedDynamicValuePath => ({ kind: 'contextualAttribute', attribute, role });

/** The person `c` on screen in `role`, and nothing else. */
const onScreen = (
  role: LabelledDynamicValueRole,
  extra: Partial<LogicSources> = {},
): LogicSources => ({
  attributes: { [role]: {} },
  entityIds: { [role]: 'c' },
  types: { [role]: PERSON },
  codebook: CODEBOOK,
  networkIndex: createNetworkIndex(NODES),
  interviewValues: VALUES,
  today: TODAY,
  ...extra,
});

const shown = (message: string, sources: LogicSources) =>
  resolveTextParts(message, 'en', sources, formattersIn('en'))
    .map((part) => (typeof part === 'string' ? part : part.text))
    .join('');

const ruleOf = (
  attribute: string,
  operator: Extract<FilterRule, { type: 'contextual' }>['options']['operator'],
  value?: string | number | string[],
): Extract<FilterRule, { type: 'contextual' }> => ({
  type: 'contextual',
  id: testId('rule'),
  options: { attribute, operator, value },
});

describe('the value of a contextual attribute of the interview', () => {
  it.each([
    ['interviewId', 'interview-1'],
    ['protocolName', 'Friends'],
    ['interviewLanguage', 'es'],
    ['today', TODAY],
  ] as const)('%s', (attribute, value) => {
    const path: ParsedDynamicValuePath = {
      kind: 'contextualAttribute',
      attribute,
    };
    expect(valueOf(readDynamicValue(path, onScreen('node')))).toBe(value);
    // A host that does not supply it leaves it missing, as an unanswered
    // attribute is.
    expect(readDynamicValue(path, { attributes: {} })).toEqual({
      missing: true,
    });
  });

  it('is shown in the language of the participant', () => {
    const sources = onScreen('node');
    expect(shown('{interviewLanguage}', sources)).toBe('Spanish');
    expect(shown('{today}', sources)).toBe('December 24, 2026');
    expect(shown('{protocolName}', sources)).toBe('Friends');
    expect(
      shown('{interviewId, select, missing {none} other {some}}', {
        attributes: {},
      }),
    ).toBe('none');
  });
});

describe('the value of a contextual attribute of a node', () => {
  it.each([
    'node',
    'focal',
    'dyadSource',
    'dyadTarget',
    // The two nodes that an edge joins.
    'edgeFrom',
    'edgeTo',
  ] as const)('is read of the node in the role %s', (role) => {
    // Text shows no attribute of these nodes, but each has a type and a number.
    const sources = onScreen(role, { labelOnlyRoles: new Set([role]) });
    expect(valueOf(readDynamicValue(ofNode('nodeType', role), sources))).toBe(
      PERSON,
    );
    expect(valueOf(readDynamicValue(ofNode('nodeNumber', role), sources))).toBe(
      2,
    );
    expect(shown(`{${role}_type} {${role}_number}`, sources)).toBe('Person 2');
  });

  it('is missing where the node is not on screen', () => {
    const elsewhere = onScreen('node', { attributes: {} });
    for (const attribute of ['nodeType', 'nodeNumber'] as const) {
      expect(readDynamicValue(ofNode(attribute, 'node'), elsewhere)).toEqual({
        missing: true,
      });
    }
  });

  it('is the number that the host gives a node that is not in the network yet', () => {
    const added = onScreen('node', {
      entityIds: {},
      nodeNumbers: { node: 3 },
    });
    expect(valueOf(readDynamicValue(ofNode('nodeNumber', 'node'), added))).toBe(
      3,
    );
  });

  it('chooses a case by the id of the node type', () => {
    const message = `{node_type, select, ${optionCaseKey(PERSON)} {them} ${optionCaseKey(PLACE)} {it} other {?}}`;
    expect(shown(message, onScreen('node'))).toBe('them');
    expect(shown(message, onScreen('node', { types: { node: PLACE } }))).toBe(
      'it',
    );
    expect(shown(message, { attributes: {} })).toBe('?');
    expect(logicInputsFor(onScreen('node'), 'en').valueOf('node_type')).toEqual(
      expect.objectContaining({ missing: false, value: PERSON }),
    );
  });
});

describe('a rule about a contextual attribute', () => {
  const met = (rule: FilterRule, sources = onScreen('node')) => {
    const condition: Condition = { rules: [rule] };
    return holds(condition, sources);
  };

  it('compares a node type as exactly one value', () => {
    expect(met(ruleOf('node_type', 'EXACTLY', PERSON))).toBe(true);
    expect(met(ruleOf('node_type', 'EXACTLY', PLACE))).toBe(false);
    expect(met(ruleOf('node_type', 'NOT', PLACE))).toBe(true);
    expect(met(ruleOf('node_type', 'NOT', PERSON))).toBe(false);
    expect(met(ruleOf('node_type', 'INCLUDES', [PERSON, PLACE]))).toBe(true);
    expect(met(ruleOf('node_type', 'INCLUDES', [PLACE]))).toBe(false);
    expect(met(ruleOf('node_type', 'EXCLUDES', [PLACE]))).toBe(true);
    expect(met(ruleOf('node_type', 'EXCLUDES', [PERSON]))).toBe(false);
  });

  it('compares the type of a node that an edge joins', () => {
    const sources = onScreen('edgeTo');
    expect(met(ruleOf('edgeTo_type', 'EXACTLY', PERSON), sources)).toBe(true);
    expect(met(ruleOf('edgeTo_type', 'EXACTLY', PLACE), sources)).toBe(false);
  });

  it('compares each other value by its type', () => {
    expect(met(ruleOf('node_number', 'GREATER_THAN', 1))).toBe(true);
    expect(met(ruleOf('node_number', 'EXACTLY', 1))).toBe(false);
    expect(met(ruleOf('today', 'LESS_THAN', '2027-01-01'))).toBe(true);
    expect(met(ruleOf('today', 'GREATER_THAN', '2027-01-01'))).toBe(false);
    expect(met(ruleOf('protocolName', 'CONTAINS', 'Fri'))).toBe(true);
    expect(met(ruleOf('protocolName', 'DOES_NOT_CONTAIN', 'Fri'))).toBe(false);
    expect(met(ruleOf('interviewLanguage', 'INCLUDES', ['es', 'fr']))).toBe(
      true,
    );
    expect(met(ruleOf('interviewLanguage', 'EXACTLY', 'en'))).toBe(false);
  });

  it('compares a missing value as an unanswered attribute', () => {
    const unsupplied = onScreen('node', { interviewValues: {} });
    expect(met(ruleOf('interviewId', 'EXISTS'))).toBe(true);
    expect(met(ruleOf('interviewId', 'EXISTS'), unsupplied)).toBe(false);
    expect(met(ruleOf('interviewId', 'NOT_EXISTS'), unsupplied)).toBe(true);
    expect(met(ruleOf('interviewId', 'EXACTLY', 'x'), unsupplied)).toBe(false);
  });

  it('is not met about a node that is not on screen', () => {
    const elsewhere = onScreen('focal');
    expect(met(ruleOf('node_type', 'NOT', PLACE), elsewhere)).toBe(false);
    expect(met(ruleOf('node_number', 'NOT_EXISTS'), elsewhere)).toBe(false);
  });
});

describe('a rule about a contextual attribute in a filter and in skip logic', () => {
  const kept = (rule: FilterRule, values = VALUES) =>
    filteredNetwork(
      NETWORK,
      { rules: [rule] },
      readsOf(NETWORK, CODEBOOK, undefined, TODAY, values),
    ).nodes.map(({ _uid }) => _uid);

  it('keeps the nodes whose number matches', () => {
    expect(kept(ruleOf('node_number', 'EXACTLY', 1))).toEqual(['a', 'b']);
    expect(kept(ruleOf('node_number', 'EXACTLY', 2))).toEqual(['c']);
  });

  it('keeps all the nodes or none by a value of the interview', () => {
    expect(kept(ruleOf('interviewLanguage', 'EXACTLY', 'es'))).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(
      kept(ruleOf('interviewLanguage', 'EXACTLY', 'es'), {
        interviewLanguage: 'fr',
      }),
    ).toEqual([]);
  });

  it.each([
    [ruleOf('interviewLanguage', 'EXACTLY', 'es'), true],
    [ruleOf('interviewLanguage', 'EXACTLY', 'fr'), false],
    [ruleOf('protocolName', 'EXACTLY', 'Friends'), true],
    [ruleOf('interviewId', 'NOT_EXISTS'), false],
    [ruleOf('today', 'EXACTLY', TODAY), true],
  ] as const)('skips a stage by %j: %s', (rule, skipped) => {
    const skipLogic: SkipLogic = { action: 'SKIP', filter: { rules: [rule] } };
    expect(
      isStageSkipped(
        skipLogic,
        readsOf(NETWORK, CODEBOOK, undefined, TODAY, VALUES),
      ),
    ).toBe(skipped);
  });
});

describe('a contextual attribute in the definitions of the codebook', () => {
  it('is read by dynamic attributes', () => {
    const interview = interviewWith();
    expect(
      valueOf(
        dynamicAttributeReading(
          { entity: 'node', of: NODES[2]! },
          NUMBER,
          interview,
        ),
      ),
    ).toBe(2);
    expect(
      valueOf(
        dynamicAttributeReading({ entity: 'interview' }, STUDY, interview),
      ),
    ).toBe('in');
    expect(
      shown(
        `{${interviewDynamicAttributeName(STUDY)}} {${dynamicAttributeName('node', NUMBER)}}`,
        onScreen('node'),
      ),
    ).toBe('in 2');
  });

  it('is read by a Label', () => {
    expect(
      evaluateNodeLabel({
        node: NODES[2]!,
        codebook: CODEBOOK,
        locale: 'en',
        formatters: formattersIn('en'),
        networkIndex: createNetworkIndex(NODES),
        interviewValues: VALUES,
      }).text,
    ).toBe('P2 of Friends');
  });
});

describe('contextualAttributeReading', () => {
  it('gives what a sort rule sorts by', () => {
    const interview = interviewWith();
    const read = (attribute: 'nodeType' | 'nodeNumber' | 'existingOrder') =>
      NODES.map((of) =>
        valueOf(
          contextualAttributeReading(
            attribute,
            { entity: 'node', of },
            interview,
          ),
        ),
      );
    expect(read('nodeType')).toEqual([PERSON, PLACE, PERSON]);
    expect(read('nodeNumber')).toEqual([1, 1, 2]);
    expect(read('existingOrder')).toEqual([1, 2, 3]);
    expect(
      contextualAttributeReading(
        'existingOrder',
        { entity: 'interview' },
        interview,
      ),
    ).toEqual({ missing: true });
    // A node that is not in the network.
    expect(
      contextualAttributeReading(
        'existingOrder',
        { entity: 'node', of: { ...NODES[0]!, _uid: 'gone' } },
        interview,
      ),
    ).toEqual({ missing: true });
  });
});

describe('what a stage reads of the network', () => {
  const stage = (content: string): Stage => ({
    id: testId('stage'),
    type: 'Information',
    label: 'Information',
    content: { en: content },
  });

  it('includes the order of the nodes where its text shows a node number', () => {
    expect(stageNetworkReads(stage('{node_number}'), undefined).nodes).toBe(
      true,
    );
    expect(stageNetworkReads(stage('{node_type} {today}'), undefined)).toEqual({
      nodes: false,
      edges: false,
    });
  });

  it('includes the order of the nodes where a condition compares a node number', () => {
    expect(
      stageNetworkReads(
        {
          ...stage('Hello'),
          conditions: {
            [testId('condition')]: {
              rules: [ruleOf('node_number', 'EXACTLY', 1)],
            },
          },
        },
        undefined,
      ).nodes,
    ).toBe(true);
  });
});

it('names each role of a node', () => {
  expect(dynamicValueNameFor(ofNode('nodeType', 'edgeFrom'))).toBe(
    'edgeFrom_type',
  );
});
