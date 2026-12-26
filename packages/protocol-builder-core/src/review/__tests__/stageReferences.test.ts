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
    ['Stage 1 · Welcome says little', 'Stage Welcome says little'],
    [
      'Stages 1 · Welcome and 3 · Friends ask the same',
      'Stages Welcome and Friends ask the same',
    ],
    ['Move 3 · Friends after 1 · Welcome', 'Move Friends after Welcome'],
    ['Ven la etapa 3 · Friends', 'Ven la etapa Friends'],
    ['阶段3 · Friends', '阶段Friends'],
    ['参与者看到阶段 1 · Welcome', '参与者看到阶段 Welcome'],
  ])('have no numbers in an app that shows none: %s', (text, expected) => {
    expect(shown(text, false)).toBe(expected);
  });

  it('lose the number of a stage that is gone, and no other word', () => {
    expect(shown('Stage 2 · Family comes after 2 · Family', true)).toBe(
      'Stage Family comes after Family',
    );
  });

  it.each(['Allow 12 · or more', 'Group A1 · Welcome', 'Version 2.1 · new'])(
    'leaves a number that names no reviewed stage: %s',
    (text) => {
      expect(shown(text, false)).toBe(text);
    },
  );
});
