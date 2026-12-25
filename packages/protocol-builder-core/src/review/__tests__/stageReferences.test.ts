import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { currentStageReferences } from '../stageReferences.ts';

const protocol = {
  stages: [{ id: 'friends' }, { id: 'welcome' }],
} as unknown as CurrentProtocol;
// The review saw another order, and a stage that is gone now.
const reviewed = ['welcome', 'family', 'friends'];

const shown = (text: string, numbersStages: boolean) =>
  currentStageReferences(text, reviewed, protocol, numbersStages);

describe('the stages that a problem names', () => {
  it('have their present numbers in an app that numbers its stages', () => {
    expect(shown('Stages 1 · Welcome and 3 · Friends ask the same', true)).toBe(
      'Stages 2 · Welcome and 1 · Friends ask the same',
    );
  });

  it.each([
    ['Stage 1 · Welcome says little', 'Welcome says little'],
    [
      'Stages 1 · Welcome and 3 · Friends ask the same',
      'Welcome and Friends ask the same',
    ],
    ['Move it after 3 · Friends', 'Move it after Friends'],
    ['参与者看到阶段 1 · Welcome', '参与者看到阶段 Welcome'],
  ])('have no numbers in an app that shows none: %s', (text, expected) => {
    expect(shown(text, false)).toBe(expected);
  });

  it('lose the number of a stage that is gone, and no other word', () => {
    expect(shown('Stage 2 · Family comes after 2 · Family', true)).toBe(
      'Family comes after Family',
    );
  });

  it('leaves a number that names no reviewed stage', () => {
    expect(shown('Allow 12 · or more', false)).toBe('Allow 12 · or more');
  });
});
