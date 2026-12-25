import { DOMParser, MIME_TYPE } from '@xmldom/xmldom';
import { beforeAll, describe, expect, it } from 'vitest';

import type { Codebook, FinishOutcome } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { exportOptions } from '../formatters/__tests__/namesFixture';
import type { InterviewExportInput } from '../input';
import type { ExportWarning } from '../output';
import { csvFile, fileFor, runRecordedExport } from './exportHarness';
import { currentProtocolLanguages } from './protocolLanguagesFixture';
import { testVariableId } from './testIds';

// Ego variables a protocol written before the outcome column existed can have:
// the internal name, which stays an ordinary column, and the printed name.
const codebook: Codebook = {
  ego: {
    variables: {
      [testVariableId('ego-internal')]: {
        name: 'finishOutcome',
        type: 'text',
      },
      [testVariableId('ego-printed')]: {
        name: 'networkCanvasFinishOutcome',
        type: 'text',
      },
    },
  },
  node: {},
};

const sessions: readonly {
  id: string;
  finishOutcome: FinishOutcome | null;
}[] = [
  { id: 'interview-completed', finishOutcome: 'completed' },
  { id: 'interview-ineligible', finishOutcome: 'ineligible' },
  { id: 'interview-terminated', finishOutcome: 'terminated' },
  { id: 'interview-unrecorded', finishOutcome: null },
];

const interview = (
  id: string,
  finishOutcome: FinishOutcome | null,
): InterviewExportInput => ({
  id,
  participantIdentifier: `case-${id}`,
  startTime: new Date('2025-01-01'),
  finishTime: finishOutcome ? new Date('2025-01-02') : null,
  protocolHash: 'protocol-1',
  finishOutcome,
  network: {
    nodes: [],
    edges: [],
    ego: {
      [entityPrimaryKeyProperty]: `${id}-ego`,
      [entityAttributesProperty]: {
        [testVariableId('ego-internal')]: `internal ${id}`,
        [testVariableId('ego-printed')]: `printed ${id}`,
      },
    },
  },
});

const graphFor = (files: Map<string, string>, id: string) =>
  new DOMParser()
    .parseFromString(fileFor(files, '.graphml', id), MIME_TYPE.XML_APPLICATION)
    .getElementsByTagName('graph')[0];

describe('an export of sessions that ended in different ways', () => {
  let files = new Map<string, string>();
  let warnings: ExportWarning[] = [];

  beforeAll(async () => {
    const run = await runRecordedExport(
      exportOptions(false),
      sessions.map(({ id, finishOutcome }) => interview(id, finishOutcome)),
      {
        hash: 'protocol-1',
        name: 'Outcome',
        codebook,
        layoutNodeTypes: {},
        ...currentProtocolLanguages,
      },
    );
    files = run.files;
    warnings = run.result.warnings;
  });

  it('writes each session’s outcome to its ego file, and leaves it empty when none was recorded', () => {
    for (const { id, finishOutcome } of sessions) {
      const [ego] = csvFile(files, '_ego.csv', id).rows;
      expect(ego?.get('networkCanvasFinishOutcome')).toBe(finishOutcome ?? '');
    }
  });

  it('writes the outcome after the interview language, before the variable columns', () => {
    expect(csvFile(files, '_ego.csv', 'interview-completed').headers).toEqual([
      'networkCanvasEgoUUID',
      'networkCanvasCaseID',
      'networkCanvasSessionID',
      'networkCanvasProtocolName',
      'sessionStart',
      'sessionFinish',
      'sessionExported',
      'APP_VERSION',
      'COMMIT_HASH',
      'networkCanvasFinishOutcome',
      'finishOutcome',
      'networkCanvasFinishOutcome_2',
    ]);
  });

  it('keeps a variable named like the outcome, and renames one with its printed name', () => {
    for (const { id } of sessions) {
      const [ego] = csvFile(files, '_ego.csv', id).rows;
      expect(ego?.get('finishOutcome')).toBe(`internal ${id}`);
      expect(ego?.get('networkCanvasFinishOutcome_2')).toBe(`printed ${id}`);
    }
    expect(warnings).toEqual([
      {
        kind: 'column-renamed',
        protocolName: 'Outcome',
        format: 'csv',
        entity: 'ego',
        variable: 'networkCanvasFinishOutcome',
        column: 'networkCanvasFinishOutcome',
        renamedTo: 'networkCanvasFinishOutcome_2',
      },
    ]);
  });

  it('writes the outcome to each GraphML graph, and leaves it out when none was recorded', () => {
    for (const { id, finishOutcome } of sessions) {
      const graph = graphFor(files, id);
      if (finishOutcome === null) {
        expect(graph?.hasAttribute('nc:finishOutcome')).toBe(false);
      } else {
        expect(graph?.getAttribute('nc:finishOutcome')).toBe(finishOutcome);
      }
    }
  });
});
