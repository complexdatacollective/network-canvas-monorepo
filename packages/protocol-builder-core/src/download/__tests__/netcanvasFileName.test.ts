import { describe, expect, it } from 'vitest';

import { netcanvasFileName } from '../netcanvasFileName.ts';

const now = new Date(2026, 2, 4, 5, 6);

describe('netcanvasFileName', () => {
  it('has the name without spaces, and the local date and time', () => {
    expect(netcanvasFileName('My  first study', now)).toBe(
      'My_first_study-2026-03-04_05-06.netcanvas',
    );
  });

  it('does not repeat the ending of an imported file', () => {
    expect(netcanvasFileName('Study.netcanvas', now)).toBe(
      'Study-2026-03-04_05-06.netcanvas',
    );
  });
});
