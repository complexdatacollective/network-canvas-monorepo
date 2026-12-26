import { describe, expect, it } from 'vitest';

import { getSkipLogicDestinationLabel } from '../skipLogicDestination.ts';

const stages = [
  { id: 'intro', label: 'Introduction' },
  { id: 'debrief', label: 'Debrief' },
  { id: 'untitled', label: '' },
];

describe('getSkipLogicDestinationLabel', () => {
  it('describes the legacy next-available behavior', () => {
    expect(getSkipLogicDestinationLabel(stages)).toBe('Next available stage');
  });

  it('describes the interview finish destination', () => {
    expect(getSkipLogicDestinationLabel(stages, { type: 'finish' })).toBe(
      'End interview',
    );
  });

  it('resolves the name of the target', () => {
    expect(
      getSkipLogicDestinationLabel(stages, {
        type: 'stage',
        stageId: 'debrief',
      }),
    ).toBe('Debrief');
  });

  it('uses an explicit label for untitled and missing targets', () => {
    expect(
      getSkipLogicDestinationLabel(stages, {
        type: 'stage',
        stageId: 'untitled',
      }),
    ).toBe('Untitled stage');
    expect(
      getSkipLogicDestinationLabel(stages, {
        type: 'stage',
        stageId: 'missing',
      }),
    ).toBe('Unknown stage');
  });
});
