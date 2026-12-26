import { describe, expect, it } from 'vitest';

import type { Codebook } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { exportOptions } from '../formatters/__tests__/namesFixture';
import type { InterviewExportInput, ProtocolExportInput } from '../input';
import { fileFor, runRecordedExportOf } from './exportHarness';
import { currentProtocolLanguages } from './protocolLanguagesFixture';
import { testVariableId } from './testIds';

const egoVariable = testVariableId('ego');

const codebook = (name: string): Codebook => ({
  ego: { variables: { [egoVariable]: { name, type: 'text' } } },
  node: {},
});

const interview = (
  id: string,
  protocolKey: string,
  protocolVersion?: number,
): InterviewExportInput => ({
  id,
  participantIdentifier: `case-${id}`,
  startTime: new Date('2025-01-01'),
  finishTime: null,
  protocolKey,
  ...(protocolVersion !== undefined && { protocolVersion }),
  finishOutcome: null,
  network: {
    nodes: [],
    edges: [],
    ego: {
      [entityPrimaryKeyProperty]: `${id}-ego`,
      [entityAttributesProperty]: { [egoVariable]: 'answer' },
    },
  },
});

const protocol = (name: string, variable = 'age'): ProtocolExportInput => ({
  hash: 'the-same-hash',
  name,
  codebook: codebook(variable),
  layoutNodeTypes: {},
  ...currentProtocolLanguages,
});

const run = async (
  interviews: InterviewExportInput[],
  protocols: Record<string, ProtocolExportInput>,
) => {
  const { files, result, requested } = await runRecordedExportOf(
    exportOptions(false),
    interviews,
    protocols,
  );
  return {
    result,
    requested,
    graphOf: (id: string) =>
      /<graph [^>]*>/.exec(fileFor(files, '.graphml', `_${id}`))?.[0] ?? '',
    egoOf: (id: string) =>
      fileFor(files, '_ego.csv', `_${id}`)
        .split('\r\n')
        .slice(0, 2)
        .map((line) => line.split(',')),
  };
};

describe('versions of a protocol', () => {
  it('exports versions with one hash under their own names and versions', async () => {
    const { result, requested, graphOf, egoOf } = await run(
      [
        interview('one', 'version-1', 1),
        interview('two', 'version-2', 2),
        interview('three', 'version-2', 2),
      ],
      {
        'version-1': protocol('First name'),
        'version-2': protocol('Second name', 'years'),
      },
    );

    expect(result.status).toBe('success');
    expect(requested).toEqual([['version-1', 'version-2']]);

    expect(graphOf('one')).toContain('nc:protocolName="First name"');
    expect(graphOf('one')).toContain('nc:protocolVersion="1"');
    expect(graphOf('two')).toContain('nc:protocolName="Second name"');
    expect(graphOf('two')).toContain('nc:protocolVersion="2"');
    for (const id of ['one', 'two', 'three']) {
      expect(graphOf(id)).toContain('nc:protocolUID="the-same-hash"');
    }

    const [firstHeaders = [], firstCells = []] = egoOf('one');
    expect(firstHeaders.slice(-2)).toEqual([
      'age',
      'networkCanvasProtocolVersion',
    ]);
    expect(firstCells.slice(-2)).toEqual(['answer', '1']);
    expect(firstCells).toContain('First name');
    const [secondHeaders = [], secondCells = []] = egoOf('two');
    expect(secondHeaders.slice(-2)).toEqual([
      'years',
      'networkCanvasProtocolVersion',
    ]);
    expect(secondCells.slice(-2)).toEqual(['answer', '2']);
    expect(secondCells).toContain('Second name');
  });

  it('writes no version when none is given', async () => {
    const { graphOf, egoOf } = await run([interview('one', 'key')], {
      key: protocol('Study'),
    });

    expect(graphOf('one')).toContain('nc:protocolName="Study"');
    expect(graphOf('one')).not.toContain('protocolVersion');
    const [headers = []] = egoOf('one');
    expect(headers.at(-1)).toBe('age');
    expect(headers).not.toContain('networkCanvasProtocolVersion');
  });

  it('renames an ego variable that has the name of the version column', async () => {
    const { result, egoOf } = await run([interview('one', 'key', 3)], {
      key: protocol('Study', 'networkCanvasProtocolVersion'),
    });

    const [headers = [], cells = []] = egoOf('one');
    expect(headers.slice(-2)).toEqual([
      'networkCanvasProtocolVersion_2',
      'networkCanvasProtocolVersion',
    ]);
    expect(cells.slice(-2)).toEqual(['answer', '3']);
    expect(result.warnings).toHaveLength(1);
  });

  it('keeps an ego variable with the name of the version column when no version is given', async () => {
    const { result, egoOf } = await run([interview('one', 'key')], {
      key: protocol('Study', 'networkCanvasProtocolVersion'),
    });

    expect(egoOf('one')[0]?.at(-1)).toBe('networkCanvasProtocolVersion');
    expect(result.warnings).toEqual([]);
  });

  it('reports an interview whose protocol is missing by its key', async () => {
    const { result } = await run(
      [interview('one', 'version-1', 1), interview('two', 'version-2', 2)],
      { 'version-1': protocol('Study') },
    );

    expect(result.failedExports).toMatchObject([
      {
        kind: 'protocol-missing',
        sessionId: 'two',
        error: { key: 'version-2' },
      },
    ]);
  });
});
