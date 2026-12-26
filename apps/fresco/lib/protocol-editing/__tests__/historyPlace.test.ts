import { describe, expect, it } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';

import { placeOfChange } from '../historyPlace';

const before = createEmptyProtocol({ name: 'Study' });
const stageId = before.stages[0]?.id ?? '';

const place = (ids: string[], after = before) =>
  placeOfChange(
    ids.map((id) => sectionId(parseSectionId(id))),
    before,
    after,
  );

describe('placeOfChange', () => {
  it.each([
    ['one stage', [`stage:${stageId}`], { page: 'stages', stageId }],
    ['a stage that is gone', ['stage:gone', 'stageOrder'], { page: 'stages' }],
    ['the order', ['stageOrder'], { page: 'stages' }],
    ['a resource', ['assets'], { page: 'resources' }],
    ['ego', ['codebook:ego'], { page: 'codebook' }],
    [
      'a type and the stages that use it',
      ['codebook:node:a', 'stage:a', 'stage:b'],
      { page: 'codebook' },
    ],
    ['the name', ['settings'], { page: 'details' }],
  ])('shows where %s changed', (_what, ids, expected) => {
    expect(place(ids)).toEqual(expected);
  });

  it('shows the languages when they changed', () => {
    const { localization } = before;
    expect(
      place(['settings', `stage:${stageId}`], {
        ...before,
        localization: {
          ...localization,
          locales: [...localization.locales, 'fr'],
        },
      }),
    ).toEqual({ page: 'languages' });
  });

  it('shows the languages when only the shared wording changed, but the stage when one changed too', () => {
    const after = {
      ...before,
      interfaceText: { ...before.interfaceText, 'navigation.next': {} },
    };
    expect(place(['settings'], after)).toEqual({ page: 'languages' });
    expect(place(['settings', `stage:${stageId}`], after)).toEqual({
      page: 'stages',
      stageId,
    });
  });
});
