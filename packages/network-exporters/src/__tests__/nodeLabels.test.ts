import { DOMParser, MIME_TYPE } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';

import type { Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  ncUUIDProperty,
} from '@codaco/shared-consts';

import type { InterviewExportInput, ProtocolExportInput } from '../input';
import type { ExportOptions } from '../options';
import { runRecordedExport } from './exportHarness';
import { suppliedWording } from './suppliedWordingFixture';
import { testTypeId, testVariableId } from './testIds';

const options: ExportOptions = {
  exportGraphML: true,
  exportCSV: false,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
};

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = testVariableId('name');

const codebook: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      variables: { [NAME]: { name: 'name', type: 'text' } },
    }),
    [PLACE]: nodeTypeFixture({ name: 'Place' }),
  },
};

const node = (
  id: string,
  type: string,
  attributes: Record<string, string> = {},
) => ({
  [entityPrimaryKeyProperty]: id,
  type,
  [entityAttributesProperty]: attributes,
});

// The nodes in the order they were added, the two types interleaved.
const interview: InterviewExportInput = {
  id: 'interview-1',
  participantIdentifier: 'case-1',
  startTime: new Date('2025-01-01'),
  finishTime: new Date('2025-01-02'),
  finishOutcome: 'completed',
  protocolHash: 'protocol-1',
  network: {
    nodes: [
      node('person-1', PERSON, { [NAME]: 'Ada' }),
      node('place-1', PLACE),
      node('person-2', PERSON),
      node('person-3', PERSON),
    ],
    edges: [],
    ego: {
      [entityPrimaryKeyProperty]: 'ego-1',
      [entityAttributesProperty]: {},
    },
  },
};

/** The GraphML label of each node the export writes, by its id. */
const exportedLabels = async (
  protocol: Omit<ProtocolExportInput, 'hash' | 'name' | 'codebook'>,
) => {
  const { files } = await runRecordedExport(options, [interview], {
    hash: 'protocol-1',
    name: 'Study',
    codebook,
    ...protocol,
  });
  const [graphml] = [...files.values()];
  if (graphml === undefined) throw new Error('No GraphML file was written');
  const document = new DOMParser().parseFromString(
    graphml,
    MIME_TYPE.XML_APPLICATION,
  );
  return Object.fromEntries(
    Array.from(document.getElementsByTagName('node')).map((element) => {
      const data = new Map(
        Array.from(element.getElementsByTagName('data')).map((datum) => [
          datum.getAttribute('key'),
          datum.textContent,
        ]),
      );
      return [data.get(ncUUIDProperty), data.get('label') ?? null];
    }),
  );
};

describe('the GraphML label an export writes for each node', () => {
  it('numbers each node among the nodes of its type, in the order they were added', async () => {
    expect(await exportedLabels({ suppliedWording })).toEqual({
      'person-1': 'Ada',
      'place-1': 'Node 1',
      'person-2': 'Node 2',
      'person-3': 'Node 3',
    });
  });

  it("is in the protocol's default language, worded as the protocol words it", async () => {
    expect(
      await exportedLabels({
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
        suppliedWording,
      }),
    ).toMatchObject({ 'place-1': 'Nœud 1', 'person-2': 'Nœud 2' });
    expect(
      await exportedLabels({
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
        interfaceText: {
          messages: {
            defaultNodeLabel: {
              en: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Person {number}}}}}',
              fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Personne {number}}}}}',
            },
          },
        },
        suppliedWording,
      }),
    ).toMatchObject({ 'place-1': 'Personne 1', 'person-2': 'Personne 2' });
  });

  // With neither the protocol's wording of the default Label nor Network
  // Canvas's, the default Label has no words to show.
  it('is not written for a node whose Label has no words', async () => {
    expect(await exportedLabels({})).toEqual({
      'person-1': null,
      'place-1': null,
      'person-2': null,
      'person-3': null,
    });
  });
});
