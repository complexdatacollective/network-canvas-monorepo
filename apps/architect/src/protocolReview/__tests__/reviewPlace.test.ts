import { describe, expect, it } from 'vitest';

import { reviewPlaceAt } from '../reviewPlace';

describe('reviewPlaceAt', () => {
  it.each([
    ['/protocol/codebook', { page: 'codebook' }],
    ['/protocol/stage/stage%201', { page: 'stage', stageId: 'stage 1' }],
    ['/protocol/stage/new', null],
    ['/protocol', null],
    ['/protocol/experiments', null],
    // An address that is not encoded correctly.
    ['/protocol/stage/%E0%A4%A', null],
  ])('reads %s', (location, place) => {
    expect(reviewPlaceAt(location)).toEqual(place);
  });
});
