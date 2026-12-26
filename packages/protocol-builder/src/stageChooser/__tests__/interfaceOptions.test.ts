import { describe, expect, it } from 'vitest';

import { INTERFACE_NAMES } from '../../interfaces/interfaceNames.ts';
import { STAGE_TYPES } from '../../stage-types.ts';
import { getInterfaceTypes } from '../interfaceOptions.ts';

describe('getInterfaceTypes', () => {
  // A protocol may end with several finish stages, so the finish stage is
  // offered too.
  it('offers every stage type once', () => {
    expect(
      getInterfaceTypes()
        .map(({ type }) => type)
        .toSorted(),
    ).toEqual([...STAGE_TYPES].toSorted());
  });

  it('gives each interface the name that the rest of the editor gives it', () => {
    for (const { type, title } of getInterfaceTypes()) {
      expect(title).toBe(INTERFACE_NAMES[type]);
    }
  });

  // A stage with no capability disappears as soon as any filter is pressed,
  // which is how the Language Chooser went missing from every filter.
  it('gives every interface at least one capability', () => {
    for (const { type, tags } of getInterfaceTypes()) {
      expect({ type, tags: tags.length > 0 }).toEqual({ type, tags: true });
    }
  });
});
