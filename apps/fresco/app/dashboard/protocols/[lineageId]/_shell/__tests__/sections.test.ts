import { describe, expect, it } from 'vitest';

import { placeOf } from '../sections';

describe('placeOf', () => {
  it('marks Overview in the menu while two versions are compared', () => {
    expect(placeOf('/dashboard/protocols/study/draft/compare').section).toBe(
      'overview',
    );
  });
});
