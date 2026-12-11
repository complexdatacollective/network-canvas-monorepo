import { configureStore } from '@reduxjs/toolkit';
import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getAssetById } from '~/utils/assetUtils';

import { ResourceBridge } from '../resourceBridge.ts';

vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  getAssetById: vi.fn(),
}));

const mockedGetAssetById = vi.mocked(getAssetById);

const ROSTER_CSV = 'surname,age\nLovelace,36\nHopper,85\n';

const bridgeWithRoster = () => {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(
    setActiveProtocol({
      schemaVersion: 8,
      codebook: {},
      stages: [],
      assetManifest: {
        roster: {
          id: 'roster',
          type: 'network',
          name: 'Roster',
          source: 'roster.csv',
        },
      },
    } as unknown as Parameters<typeof setActiveProtocol>[0]),
  );
  mockedGetAssetById.mockResolvedValue({
    id: 'roster',
    name: 'roster.csv',
    data: new Blob([ROSTER_CSV]),
  } as unknown as Awaited<ReturnType<typeof getAssetById>>);
  return new ResourceBridge(store);
};

describe('inspecting a network data file', () => {
  it('answers with its columns in the order of the file, each with the type inferred from its values and its first values', async () => {
    const inspected = await bridgeWithRoster().inspect('roster', undefined);

    if (inspected.status !== 'ok') throw new Error('the inspection failed');
    const { columns, variableNames } = inspected.data;
    expect(columns && Redacted.value(columns)).toEqual([
      {
        heading: 'surname',
        inferredType: { type: 'text' },
        sampleValues: ['Lovelace', 'Hopper'],
        storableTypes: [],
        optionValues: ['Lovelace', 'Hopper'],
      },
      {
        heading: 'age',
        inferredType: { type: 'number' },
        sampleValues: ['36', '85'],
        storableTypes: ['number', 'scalar'],
        optionValues: [36, 85],
      },
    ]);
    expect(variableNames && Redacted.value(variableNames)).toEqual([
      'surname',
      'age',
    ]);
  });
});
