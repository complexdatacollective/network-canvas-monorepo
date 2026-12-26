import { describe, expect, it } from 'vitest';

import type { GetInterviewByIdQuery } from '~/queries/interviews';

import { mapLegacyInterviewPayload } from '../mapInterviewPayload';

type Source = NonNullable<GetInterviewByIdQuery>;

/** A schema 8 interview row shaped as `getInterviewById` returns it. */
// The original upload, which the asset route serves without authentication. The
// query does not select it, and the payload must not say where it is if a row
// has it all the same.
const ORIGINAL_FILE = {
  originalFileKey: 'ORIGINAL_FILE_KEY_SECRET',
  originalFileUrl: 'https://files.example/ORIGINAL_FILE_URL_SECRET.netcanvas',
};

function makeSource(): Source {
  return {
    id: 'interview-1',
    startTime: new Date('2026-01-01T00:00:00.000Z'),
    finishTime: null,
    exportTime: null,
    lastUpdated: new Date('2026-01-02T00:00:00.000Z'),
    network: {
      nodes: [],
      edges: [],
      ego: { _uid: 'ego-1', attributes: {} },
    },
    participantId: 'participant-1',
    protocolId: 'protocol-1',
    currentStep: 2,
    stageMetadata: null,
    isSynthetic: false,
    syncRevision: 4,
    finishStageId: null,
    finishOutcome: null,
    protocol: {
      id: 'protocol-1',
      hash: 'abc123',
      name: 'Schema 8 Protocol',
      schemaVersion: 8,
      description: null,
      importedAt: new Date('2026-01-01T00:00:00.000Z'),
      stages: [],
      codebook: { node: {}, edge: {} },
      localization: null,
      interfaceText: null,
      experiments: {},
      ...ORIGINAL_FILE,
      lineageId: null,
      assets: [],
    },
  };
}

describe('mapLegacyInterviewPayload', () => {
  it('hands the schema 8 interview its protocol without the original file', () => {
    const result = mapLegacyInterviewPayload(makeSource());
    if (!result.success) throw new Error('Expected a readable interview');

    expect(result.payload.protocol).toMatchObject({
      id: 'protocol-1',
      name: 'Schema 8 Protocol',
      schemaVersion: 8,
      hash: 'abc123',
    });
    const serialised = JSON.stringify(result.payload);
    for (const marker of [
      'originalFileKey',
      'originalFileUrl',
      'ORIGINAL_FILE_KEY_SECRET',
      'ORIGINAL_FILE_URL_SECRET',
    ])
      expect(serialised).not.toContain(marker);
  });

  it('starts from the stored step and sync revision', () => {
    const result = mapLegacyInterviewPayload(makeSource());
    if (!result.success) throw new Error('Expected a readable interview');

    expect(result.initialStep).toBe(2);
    expect(result.initialSyncRevision).toBe(4);
  });

  it('keeps the URL of a resource whose ID is __proto__', () => {
    const source = makeSource();
    source.protocol.assets = [
      {
        assetId: '__proto__',
        name: 'Photo',
        type: 'image',
        url: 'https://files.example/photo.jpg',
        value: null,
      },
    ];

    const result = mapLegacyInterviewPayload(source);
    if (!result.success) throw new Error('Expected a readable interview');

    expect(Object.keys(result.assetUrls)).toEqual(['__proto__']);
    expect(result.assetUrls['__proto__']).toBe(
      'https://files.example/photo.jpg',
    );
  });

  it('gives no address for an API key, even when its row has one', () => {
    const source = makeSource();
    source.protocol.assets = ['image', 'apikey'].map((type) => ({
      assetId: type,
      name: 'Resource',
      type,
      url: `/api/assets/${type}`,
      value: null,
    }));

    const result = mapLegacyInterviewPayload(source);
    if (!result.success) throw new Error('Expected a readable interview');

    expect(result.assetUrls).toEqual({ image: '/api/assets/image' });
  });
});
