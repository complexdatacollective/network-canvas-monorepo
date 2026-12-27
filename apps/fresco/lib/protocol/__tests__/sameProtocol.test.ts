import { describe, expect, it } from 'vitest';

import type { VersionedProtocol } from '@codaco/protocol-validation';

import { type ProtocolWithAssets, sameProtocol } from '../sameProtocol';

type Options = {
  assetId?: string;
  sha256?: string | null;
  storageKey?: string;
  assetName?: string;
  keyId?: string;
  keyValue?: string;
  document?: { description?: string; stages?: Record<string, unknown>[] };
};

const protocol = ({
  assetId = 'map',
  sha256 = 'hash-of-map',
  storageKey = 'stored-map',
  assetName = 'Map',
  keyId = 'token',
  keyValue = 'secret',
  document = {},
}: Options = {}): ProtocolWithAssets => {
  // The schema 8 type leaves the stages and the resources open, so a stage here
  // can be just what the comparison reads: a setting and a text that name the
  // resources.
  const versioned: VersionedProtocol = {
    name: 'Friends',
    description: 'About friends',
    schemaVersion: 8,
    lastModified: '2026-01-01T00:00:00.000Z',
    codebook: {},
    stages: [
      {
        id: 'stage',
        background: { image: assetId },
        tokenAssetId: keyId,
        text: `Look:\n\n![](asset:${assetId}?size=small)`,
      },
    ],
    assetManifest: {
      [assetId]: { type: 'image', name: assetName, source: 'a.png' },
      [keyId]: { type: 'apikey', name: 'Token', value: keyValue },
    },
    ...document,
  };
  return {
    document: versioned,
    assets: [
      { assetId, key: storageKey, sha256, value: null },
      { assetId: keyId, key: keyId, sha256: null, value: keyValue },
    ],
  };
};

describe('sameProtocol', () => {
  it('ignores the order of keys and the time of the last change', () => {
    const { document, assets } = protocol();
    const reordered: VersionedProtocol = {
      ...Object.fromEntries(Object.entries(document).toReversed()),
      schemaVersion: 8,
      codebook: {},
      stages: protocol().document.stages.map((stage) => ({ ...stage })),
      lastModified: '2026-05-05T00:00:00.000Z',
    };
    expect(Object.keys(reordered)[0]).not.toBe(Object.keys(document)[0]);
    expect(sameProtocol(protocol(), { document: reordered, assets })).toBe(
      true,
    );
  });

  it('ignores the order of the languages, but not the default language', () => {
    const inLanguages = (
      defaultLocale: string,
      locales: string[],
    ): ProtocolWithAssets => ({
      document: {
        name: 'Friends',
        schemaVersion: 9,
        localization: { defaultLocale, locales },
        codebook: {},
        stages: [],
      },
      assets: [],
    });
    const original = inLanguages('en', ['en', 'es']);
    expect(sameProtocol(original, inLanguages('en', ['es', 'en']))).toBe(true);
    expect(sameProtocol(original, inLanguages('es', ['en', 'es']))).toBe(false);
  });

  it('is false when the description is different', () => {
    const changed = protocol({ document: { description: 'About family' } });
    expect(sameProtocol(protocol(), changed)).toBe(false);
  });

  it('is false when a stage is different', () => {
    expect(
      sameProtocol(protocol(), protocol({ document: { stages: [] } })),
    ).toBe(false);
  });

  it('is true for the same files and keys under other ids', () => {
    const other = protocol({
      assetId: 'other-map',
      storageKey: 'other-key',
      keyId: 'other-token',
    });
    expect(sameProtocol(protocol(), other)).toBe(true);
  });

  it('is false when a stage uses another resource of the same protocol', () => {
    const withStage = (image: string): ProtocolWithAssets => ({
      document: {
        schemaVersion: 8,
        codebook: {},
        stages: [{ background: { image } }],
        assetManifest: {
          map: { type: 'image', name: 'Map', source: 'a.png' },
          plan: { type: 'image', name: 'Plan', source: 'b.png' },
        },
      },
      assets: [
        { assetId: 'map', key: 'a', sha256: 'a', value: null },
        { assetId: 'plan', key: 'b', sha256: 'b', value: null },
      ],
    });
    expect(sameProtocol(withStage('map'), withStage('map'))).toBe(true);
    expect(sameProtocol(withStage('map'), withStage('plan'))).toBe(false);
  });

  it('is false when a file, its name or the value of a key is different', () => {
    expect(sameProtocol(protocol(), protocol({ sha256: 'another' }))).toBe(
      false,
    );
    expect(sameProtocol(protocol(), protocol({ assetName: 'Town' }))).toBe(
      false,
    );
    expect(sameProtocol(protocol(), protocol({ keyValue: 'another' }))).toBe(
      false,
    );
  });

  it('compares a file that could not be hashed by its place in storage', () => {
    const lost = { sha256: null };
    expect(sameProtocol(protocol(lost), protocol(lost))).toBe(true);
    expect(
      sameProtocol(protocol(lost), protocol({ ...lost, storageKey: 'b' })),
    ).toBe(false);
  });
});
