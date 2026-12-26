import type { NodeDefinition } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  caseProperty,
  codebookHashProperty,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  finishOutcomeProperty,
  protocolName,
  protocolProperty,
  sessionExportTimeProperty,
  sessionFinishTimeProperty,
  sessionProperty,
  sessionStartTimeProperty,
} from '@codaco/shared-consts';

import {
  testObjectId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '../../__tests__/testIds';
import type {
  ExportCodebook,
  FormattedSession,
  SessionWithResequencedIDs,
} from '../../input';
import type { ExportOptions } from '../../options';
import { insertEgoIntoSessionNetwork } from '../../session/insertEgoIntoSessionNetworks';
import { resequenceSessionIds } from '../../session/resequenceIds';

export const exportOptions = (
  useScreenLayoutCoordinates: boolean,
): ExportOptions => ({
  exportGraphML: true,
  exportCSV: true,
  globalOptions: {
    useScreenLayoutCoordinates,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
});

/*
 * Record ids are UUIDs; every name is what a researcher might
 * type once names are free: other scripts, spaces, punctuation, quotes and
 * commas (which CSV must quote). Each owner has a dynamic attribute, whose
 * columns are made from its name in the same way. The layout's positions are
 * columns of the person type only, the type a stage sets it for.
 */
export const namesCodebook = {
  ego: {
    variables: {
      [testVariableId('ego-name')]: {
        name: 'Nom (prénom)',
        type: 'text',
      },
      [testVariableId('ego-answer')]: {
        name: 'Réponse oui/non',
        type: 'categorical',
        options: [
          {
            id: testOptionId('Réponse oui/non/oui'),
            label: { en: 'Yes' },
            value: 'oui',
          },
          {
            id: testOptionId('Réponse oui/non/peut être'),
            label: { en: 'Maybe' },
            value: 'peut être',
          },
          {
            id: testOptionId('Réponse oui/non/non'),
            label: { en: 'No' },
            value: 'non',
          },
        ],
      },
    },
    dynamicAttributes: {
      [testObjectId('ego-group')]: {
        name: "Groupe d'âge",
        type: 'number',
        value: { number: 1 },
      },
    },
  },
  interview: {
    dynamicAttributes: {
      [testObjectId('interview-size')]: {
        name: 'Taille du réseau, "totale"',
        type: 'categorical',
        options: [
          {
            id: testOptionId('Taille/très petite'),
            label: { en: 'Very small' },
            value: 'très petite',
          },
          {
            id: testOptionId('Taille/grande'),
            label: { en: 'Large' },
            value: 'grande',
          },
        ],
        value: {
          cases: [
            {
              conditionId: testObjectId('interview-size-condition'),
              when: 'met',
              value: { option: testOptionId('Taille/grande') },
            },
          ],
        },
      },
    },
  },
  node: {
    [testTypeId('person')]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>(
      {
        name: 'Close Friend',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [testVariableId('p-name')]: {
            name: 'Full name',
            type: 'text',
          },
          [testVariableId('p-age')]: {
            name: '年齢 (years)',
            type: 'number',
          },
          [testVariableId('p-eyes')]: {
            name: 'Eye colour, "natural"',
            type: 'categorical',
            options: [
              {
                id: testOptionId('Eye colour, "natural"/light blue'),
                label: { en: 'Light blue' },
                value: 'light blue',
              },
              {
                id: testOptionId('Eye colour, "natural"/褐色'),
                label: { en: 'Brown' },
                value: '褐色',
              },
              {
                id: testOptionId('Eye colour, "natural"/5'),
                label: { en: 'Five' },
                value: 5,
              },
            ],
          },
          [testVariableId('p-rank')]: {
            name: 'Rank #',
            type: 'ordinal',
            options: [
              { id: testOptionId('Rank #/1'), label: { en: 'Low' }, value: 1 },
              { id: testOptionId('Rank #/2'), label: { en: 'High' }, value: 2 },
            ],
          },
          [testVariableId('p-close')]: {
            name: 'Is this person close?',
            type: 'boolean',
          },
        },
        dynamicAttributes: {
          [testObjectId('p-generation')]: {
            name: '世代 / generation',
            type: 'number',
            value: { number: 2 },
          },
        },
      },
    ),
    [testTypeId('place')]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: '場所',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: {
        [testVariableId('pl-name')]: {
          name: 'Full name',
          type: 'text',
        },
        [testVariableId('pl-note')]: {
          name: 'Note / remarks',
          type: 'text',
        },
      },
    }),
  },
  edge: {
    [testTypeId('knows')]: {
      name: 'Knows well',
      color: 'edge-color-seq-1',
      variables: {
        [testVariableId('k-kind')]: {
          name: 'Kind of tie',
          type: 'categorical',
          options: [
            {
              id: testOptionId('Kind of tie/family member'),
              label: { en: 'Family' },
              value: 'family member',
            },
            {
              id: testOptionId('Kind of tie/ami'),
              label: { en: 'Friend' },
              value: 'ami',
            },
          ],
        },
        [testVariableId('k-weight')]: {
          name: 'weight (%)',
          type: 'number',
        },
      },
      dynamicAttributes: {
        [testObjectId('k-since')]: {
          name: 'known since?',
          type: 'datetime',
          value: { date: '2020-01-02' },
        },
      },
    },
  },
  layouts: {
    [testVariableId('p-pos')]: { name: 'map position' },
  },
  layoutNodeTypes: {
    [testVariableId('p-pos')]: [testTypeId('person')],
  },
} satisfies ExportCodebook;

export const namesSession = (): FormattedSession => ({
  nodes: [
    {
      [entityPrimaryKeyProperty]: 'node-a',
      type: testTypeId('person'),
      [entityAttributesProperty]: {
        [testVariableId('p-name')]: 'Dee',
        [testVariableId('p-age')]: 40,
        [testVariableId('p-pos')]: { x: 0.25, y: 0.5 },
        [testVariableId('p-eyes')]: ['light blue', 5],
        [testVariableId('p-rank')]: 2,
        [testVariableId('p-close')]: true,
      },
    },
    {
      [entityPrimaryKeyProperty]: 'node-b',
      type: testTypeId('person'),
      [entityAttributesProperty]: {
        [testVariableId('p-name')]: 'Carl, "C"',
        [testVariableId('p-age')]: 3.5,
      },
    },
    {
      [entityPrimaryKeyProperty]: 'node-c',
      type: testTypeId('place'),
      [entityAttributesProperty]: {
        [testVariableId('pl-name')]: 'Home',
        [testVariableId('pl-note')]: 'next to the café',
      },
    },
  ],
  edges: [
    {
      [entityPrimaryKeyProperty]: 'edge-a',
      from: 'node-a',
      to: 'node-b',
      type: testTypeId('knows'),
      [entityAttributesProperty]: {
        [testVariableId('k-kind')]: ['family member'],
        [testVariableId('k-weight')]: 2,
      },
    },
  ],
  ego: {
    [entityPrimaryKeyProperty]: 'ego-1',
    [entityAttributesProperty]: {
      [testVariableId('ego-name')]: 'Enzo',
      [testVariableId('ego-answer')]: ['peut être'],
    },
  },
  protocolKey: 'protocol',
  sessionVariables: {
    [caseProperty]: 'case-1',
    [protocolName]: 'protocol name',
    [protocolProperty]: 'protocol-1',
    [sessionProperty]: 'session-1',
    [sessionStartTimeProperty]: '100',
    [sessionFinishTimeProperty]: '200',
    [sessionExportTimeProperty]: '300',
    [codebookHashProperty]: 'hash',
    [finishOutcomeProperty]: 'completed',
    APP_VERSION: 'v',
    COMMIT_HASH: 'c',
  },
});

export const prepareSession = (
  session: FormattedSession,
): SessionWithResequencedIDs =>
  resequenceSessionIds(insertEgoIntoSessionNetwork(session));

// The first record of a CSV, quotes included: enough to read a header row or
// one row of data.
export const parseCsvRecord = (csv: string): string[] => {
  const record: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (quoted) {
      if (character === '"' && csv[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      record.push(field);
      field = '';
    } else if (character === '\r' || character === '\n') {
      break;
    } else {
      field += character;
    }
  }
  record.push(field);
  return record;
};
