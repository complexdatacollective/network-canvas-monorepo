import { describe, expect, it } from 'vitest';

import { displayNameOf } from '../lineage';

describe('the name of a protocol on the screen', () => {
  it.each([
    [{ ownName: null, name: 'Study.netcanvas' }, 'Study'],
    [{ ownName: null, name: 'Study.NetCanvas' }, 'Study'],
    [{ ownName: null, name: 'Study.netcanvas 2' }, 'Study.netcanvas 2'],
    [{ ownName: 'Friends', name: 'Study.netcanvas' }, 'Friends'],
  ])('is not the name of its file: %o', (row, name) => {
    expect(displayNameOf(row)).toBe(name);
  });
});
