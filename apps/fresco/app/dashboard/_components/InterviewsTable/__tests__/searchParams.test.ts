import { describe, expect, it } from 'vitest';

import { parseAsProtocolVersions, searchParamsCache } from '../searchParams';

describe('the protocols and versions in the address of the interviews', () => {
  it('reads what it writes', () => {
    const value = [
      { lineageId: 'networks', versions: [2, 3] },
      { lineageId: 'care', versions: 'all' as const },
    ];
    const text = parseAsProtocolVersions.serialize(value);
    expect(text).toBe('networks.2.3,care');
    expect(parseAsProtocolVersions.parse(text)).toEqual(value);
  });

  it('reads an address from before versions could be chosen', () => {
    expect(
      searchParamsCache.parse({ iv_protocol: 'networks,care' }).protocol,
    ).toEqual([
      { lineageId: 'networks', versions: 'all' },
      { lineageId: 'care', versions: 'all' },
    ]);
  });

  it.each(['', 'networks.x', 'networks.0', '.2', 'networks.99999999999'])(
    'ignores %j',
    (text) => {
      expect(parseAsProtocolVersions.parse(text)).toBeNull();
    },
  );
});
