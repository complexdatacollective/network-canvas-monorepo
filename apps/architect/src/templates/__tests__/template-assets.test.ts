import { afterEach, describe, expect, it, vi } from 'vitest';

import { catalogue } from '../../../../../packages/protocols/catalogue';
import { createAssetUrlMap, loadCatalogueAssets } from '../template-assets';

const entryOf = (id: string) => {
  const entry = catalogue.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`Missing catalogue entry: ${id}`);
  return entry;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('template asset lookup', () => {
  it('keys each URL by the path that the catalogue gives, so equal file names stay apart', () => {
    const lookup = createAssetUrlMap({
      '../../../../packages/protocols/templates/one/assets/shared.csv':
        '/assets/one-shared.csv',
      '../../../../packages/protocols/templates/two/assets/shared.csv':
        '/assets/two-shared.csv',
      '../../../../packages/protocols/sample/assets/shared.csv':
        '/assets/sample-shared.csv',
    });

    expect([...lookup]).toEqual([
      ['templates/one/assets/shared.csv', '/assets/one-shared.csv'],
      ['templates/two/assets/shared.csv', '/assets/two-shared.csv'],
      ['sample/assets/shared.csv', '/assets/sample-shared.csv'],
    ]);
  });
});

describe('loadCatalogueAssets', () => {
  it.each(['transnational-networks', 'sample'])(
    'fetches every file of %s under its resource id',
    async (id) => {
      const fetchMock = vi.fn(async (url: string) => new Response(url));
      vi.stubGlobal('fetch', fetchMock);
      const { files } = entryOf(id);

      const assets = await loadCatalogueAssets(entryOf(id));

      expect(
        assets.map(({ id: assetId, name }) => ({ assetId, name })),
      ).toEqual(files.map(({ assetId, name }) => ({ assetId, name })));
      const urls = fetchMock.mock.calls.map(([url]) => url);
      expect(new Set(urls).size).toBe(files.length);
      for (const [index, url] of urls.entries()) {
        // Vite gives a small file as a data URL, which has no path to compare.
        if (url.startsWith('data:')) continue;
        expect(url.endsWith(files[index]?.path ?? 'missing')).toBe(true);
      }
    },
  );

  it('fails when a file cannot be fetched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    await expect(
      loadCatalogueAssets(entryOf('transnational-networks')),
    ).rejects.toThrow('404');
  });
});
