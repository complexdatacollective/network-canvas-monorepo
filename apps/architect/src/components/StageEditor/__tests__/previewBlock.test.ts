import { describe, expect, it } from 'vitest';

import type {
  ElsewhereProblem,
  StageCheckResult,
  StageCheckSnapshot,
} from '@codaco/protocol-builder/stage-editor-contract';

import { previewBlockOf } from '../previewBlock';

const refused = (
  elsewhere: readonly ElsewhereProblem[] = [],
): StageCheckResult => ({
  inputKey: 'draft',
  status: 'checked',
  stage: [],
  whole: ['Refused.'],
  fields: {},
  elsewhere,
  standing: 0,
  accepted: false,
  previewable: false,
});

const snapshot = (
  result: StageCheckResult,
  reporting: boolean,
): StageCheckSnapshot => ({ result, stale: false, reporting });

const inAnotherStage: ElsewhereProblem = {
  key: 'bin',
  place: { kind: 'stage', stageId: 'bin', position: 3, label: undefined },
  placeName: 'Stage 3',
  problem: 'Too many bins.',
};

/**
 * The check answers whether the draft is refused; whether its problems are
 * listed is the Issues list's own answer (see `StageEditorToolbar`), so a
 * refused draft is one reason whatever the editor is listing.
 */
describe('a draft the check refuses', () => {
  it('is refused while the editor lists the stage’s problems', () => {
    expect(previewBlockOf(snapshot(refused(), true))).toEqual({
      reason: 'refused',
    });
  });

  it('is refused when it causes a problem elsewhere', () => {
    expect(previewBlockOf(snapshot(refused([inAnotherStage]), false))).toEqual({
      reason: 'refused',
    });
  });

  it('is refused for a new stage before a save of it was refused', () => {
    expect(previewBlockOf(snapshot(refused(), false))).toEqual({
      reason: 'refused',
    });
  });
});
