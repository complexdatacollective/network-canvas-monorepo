import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  collectMigrationResources,
  type Codebook,
  migrateProtocol,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import { readNodeLabel } from '../../interfaces/Anonymisation/nodeLabel';
import { useTextFormatting } from '../../localization/ProtocolLocalizationProvider';
import { parseExternalNetworkAsset } from '../rosterData';

const PERSON = testTypeId('v8 surname person');
const AGE = testVariableId('v8 surname age');

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The formatters that the interview reads a Label with, in English. */
const englishFormatters = () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <InterviewI18nProvider>
      <TestProtocolLocalization>{children}</TestProtocolLocalization>
    </InterviewI18nProvider>
  );
  const { result } = renderHook(() => useTextFormatting(), { wrapper });
  return result.current.formatters;
};

/**
 * A schema 8 protocol with one roster stage that reads `file`, for a node
 * type that declares only `age`. Schema 8 kept every column of the file on
 * the node, so `last_name` was kept although the codebook did not declare it.
 */
const schema8Roster = (file: string) => ({
  name: 'Surnames',
  schemaVersion: 8,
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [AGE]: { name: 'age', type: 'number' } },
      },
    },
    edge: {},
    ego: { variables: {} },
  },
  assetManifest: {
    people: { id: 'people', type: 'network', name: file, source: file },
  },
  stages: [
    {
      id: testId('v8 surname roster'),
      type: 'NameGeneratorRoster',
      label: 'Roster',
      subject: { entity: 'node', type: PERSON },
      dataSource: 'people',
      prompts: [{ id: testId('v8 surname prompt'), text: 'Who?' }],
    },
  ],
});

// The starting Label finds a name in any text attribute whose name contains
// "name". After the 8 to 9 migration, a column that the codebook did not
// declare is stored in an attribute named after its heading, so a roster's
// `last_name` column still labels its rows.
describe('the starting Label of a roster row, after the 8 to 9 migration', () => {
  it.each([
    ['a CSV file', 'people.csv', 'last_name,age\nLi,30\nGonzález,41\n'],
    [
      'a JSON network',
      'people.json',
      JSON.stringify({
        nodes: [
          { [entityAttributesProperty]: { last_name: 'Li', age: 30 } },
          { [entityAttributesProperty]: { last_name: 'González', age: 41 } },
        ],
      }),
    ],
  ])(
    'shows the undeclared last_name column of %s',
    async (_kind, file, data) => {
      const document = schema8Roster(file);
      const migrated = migrateProtocol(
        document,
        9,
        await collectMigrationResources(document, [
          { id: 'people', name: file, data },
        ]),
      );

      const lastName = Object.entries(
        migrated.codebook.node?.[PERSON]?.variables ?? {},
      ).find(([, variable]) => variable.name === 'last_name');
      if (lastName === undefined) throw new Error('No last_name attribute');
      const [lastNameId, lastNameVariable] = lastName;
      expect(lastNameVariable.type).toBe('text');

      const [stage] = migrated.stages;
      if (stage?.type !== 'NameGeneratorRoster') throw new Error('No roster');
      expect(stage.columnMapping).toContainEqual({
        column: 'last_name',
        variable: lastNameId,
      });

      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(new Response(data))),
      );
      const nodes = await parseExternalNetworkAsset({
        sourceFileName: file,
        url: 'stub://people',
        codebook: migrated.codebook,
        subject: { entity: 'node', type: PERSON },
        columnMapping: stage.columnMapping,
      });

      const formatters = englishFormatters();
      const codebook: Codebook = migrated.codebook;
      const labels = nodes.map(
        (node, index) =>
          readNodeLabel(
            node,
            {
              codebook,
              locale: 'en',
              formatters,
              unavailable: 'Unavailable',
              networkIndex: undefined,
              connectivity: undefined,
              outcomeOf: () => undefined,
              interviewValues: {},
              today: '2026-12-24',
            },
            { nodeNumber: index + 1 },
          ).text,
      );
      expect(labels).toEqual(['Li', 'González']);
    },
  );
});
