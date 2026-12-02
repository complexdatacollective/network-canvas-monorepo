import { describe, expect, it } from 'vitest';

import { retirableAssets } from '../retiredAssets.ts';

const image = (name: string) => ({
  type: 'image',
  name,
  source: `${name}.svg`,
});

const protocol = {
  codebook: {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        customShapes: { cloud: { name: 'Cloud', asset: 'cloud' } },
      },
    },
  },
  stages: [],
  assetManifest: { cloud: image('cloud'), star: image('star') },
};

describe('retirableAssets', () => {
  it('deletes only manifest entries that nothing in the protocol uses', () => {
    expect(
      retirableAssets(protocol, ['star', 'cloud', 'no-such-asset', 'star']),
    ).toEqual(['star']);
  });

  it('retires nothing from a protocol without a manifest', () => {
    expect(retirableAssets({ codebook: {}, stages: [] }, ['star'])).toEqual([]);
  });
});
