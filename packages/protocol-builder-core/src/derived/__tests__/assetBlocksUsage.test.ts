import { describe, expect, it } from 'vitest';

import {
  createEntityTypeId,
  createProtocolObjectId,
  type CurrentProtocol,
  type LocalizedString,
} from '@codaco/protocol-validation';

import { assetIndexOf } from '../indexes.ts';
import { unusedAssetsOf } from '../issues.ts';

type Stage = CurrentProtocol['stages'][number];

const assetManifest: CurrentProtocol['assetManifest'] = {
  a: { id: 'a', type: 'image', name: 'a.png', source: 'a.png' },
  b: { id: 'b', type: 'audio', name: 'b.mp3', source: 'b.mp3' },
  c: { id: 'c', type: 'video', name: 'c.mp4', source: 'c.mp4' },
  d: { id: 'd', type: 'image', name: 'd.png', source: 'd.png' },
  e: { id: 'e', type: 'image', name: 'e.png', source: 'e.png' },
};

const protocolWith = (stages: Stage[]): CurrentProtocol => ({
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest,
  codebook: { node: {}, edge: {}, ego: {} },
  stages,
});

const information = (content: LocalizedString): Stage => ({
  id: createProtocolObjectId(),
  type: 'Information',
  label: 'Info',
  content,
});

describe('assets shown as blocks in the text of an Information stage', () => {
  it('counts every file one text shows as used, not only the last', () => {
    const protocol = protocolWith([
      information({
        en: '# Page\n\n![](asset:a)\n\n![](asset:b?loop=false)\n\n![](asset:c?size=large)',
      }),
    ]);

    expect(new Set(Object.values(assetIndexOf(protocol)))).toEqual(
      new Set(['a', 'b', 'c']),
    );
    expect(unusedAssetsOf(protocol).names).toEqual(['d.png', 'e.png']);
  });

  it('counts a file shown only in a second language as used', () => {
    const protocol = protocolWith([
      information({
        en: '![](asset:a)\n\n![](asset:b)\n\n![](asset:c)',
        fr: '![](asset:d)',
      }),
    ]);

    expect(Object.values(assetIndexOf(protocol)).toSorted()).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
    expect(unusedAssetsOf(protocol).names).toEqual(['e.png']);
  });

  it('counts a file shown twice, and a file shown in two stages', () => {
    const protocol = protocolWith([
      information({ en: '![](asset:a)\n\n![](asset:a)' }),
      { ...information({ en: '![](asset:a)' }), id: createProtocolObjectId() },
    ]);

    expect(new Set(Object.values(assetIndexOf(protocol)))).toEqual(
      new Set(['a']),
    );
    expect(unusedAssetsOf(protocol).count).toBe(4);
  });

  it('does not count a file only named inside a code span or code block', () => {
    const protocol = protocolWith([
      information({
        en: 'Write `![](asset:a)` to show it.\n\n```\n![](asset:b)\n```',
      }),
    ]);

    expect(Object.values(assetIndexOf(protocol))).toEqual([]);
    expect(unusedAssetsOf(protocol).count).toBe(5);
  });

  it('does not count a file named in the text of a stage that is not an Information stage', () => {
    const protocol = protocolWith([
      {
        id: createProtocolObjectId(),
        type: 'DyadCensus',
        label: 'Names',
        prompts: [
          {
            id: createProtocolObjectId(),
            text: { en: '![](asset:a)' },
            createEdge: createEntityTypeId(),
            nodeTypes: [createEntityTypeId()],
          },
        ],
      },
    ]);

    expect(Object.values(assetIndexOf(protocol))).not.toContain('a');
    expect(unusedAssetsOf(protocol).names).toContain('a.png');
  });
});
