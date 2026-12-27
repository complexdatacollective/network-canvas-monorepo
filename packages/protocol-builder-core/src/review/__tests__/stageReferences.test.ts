import { describe, expect, it } from 'vitest';

import { withoutStageNumbers } from '../stageReferences.ts';

const reviewed = ['welcome', 'family', 'friends'];

describe('the stages that a problem names', () => {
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
  ])('have no numbers: %s', (text, expected) => {
    expect(withoutStageNumbers(text, reviewed)).toBe(expected);
  });

  it.each(['Allow 12 · or more', 'Group A1 · Welcome', 'Version 2.1 · new'])(
    'leaves a number that names no reviewed stage: %s',
    (text) => {
      expect(withoutStageNumbers(text, reviewed)).toBe(text);
    },
  );
});
