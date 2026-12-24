import { describe, expect, it } from 'vitest';

import { getAccepts, getSupportedAssetType } from '../importAsset.ts';

describe('getSupportedAssetType', () => {
  it('recognizes SVG files as image resources', () => {
    expect(getSupportedAssetType('responsive-background.svg')).toBe('image');
    expect(getSupportedAssetType('RESPONSIVE-BACKGROUND.SVG')).toBe('image');
  });

  it('refuses a file with an extension that is not a resource, and one with no extension', () => {
    expect(getSupportedAssetType('notes.txt')).toBe(false);
    expect(getSupportedAssetType('csv')).toBe(false);
  });
});

describe('getAccepts', () => {
  it('gives the extensions of one type of resource, or of them all', () => {
    expect(getAccepts('network')).toEqual(['.csv', '.json']);
    expect(getAccepts()).toEqual(
      expect.arrayContaining(['.csv', '.png', '.mp3', '.mp4', '.geojson']),
    );
  });
});
