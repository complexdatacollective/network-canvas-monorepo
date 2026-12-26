import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { informationStageEditor } from '../../editors/information/InformationStageEditor.ts';
import { loadFixtureStage } from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';

const CONDITION_ID = testId('condition/no-rules');
const CONDITION = dynamicValueNameFor({
  kind: 'condition',
  conditionId: CONDITION_ID,
});

const NO_RULES =
  'Create or edit content contains conditional text or a conditional section with a case that has no rules. Add a rule to the case, or delete the case.';

/** An Information stage whose text has logic that chooses by a condition with no rules. */
const openWithLogicWithoutRules = () => {
  const { type, fields } = loadFixtureStage('information-1');
  return renderStageEditor({
    stage: {
      type,
      fields: {
        ...fields,
        content: {
          'en-US': `{${CONDITION}, select, true {Welcome back.} other {Welcome.}}`,
        },
        conditions: { [CONDITION_ID]: { rules: [] } },
      },
    },
    registry: informationStageEditor,
  });
};

describe('logic in a stage’s text whose rules are missing', () => {
  it('refuses the save and files the fault under the section that contains the text', async () => {
    const harness = openWithLogicWithoutRules();
    await harness.opened();

    expect(await harness.submit()).toBeNull();

    await waitFor(() =>
      expect(
        harness
          .outline()
          .find((section) => section.title === 'Configure content')?.state,
      ).toMatch(/^Has a problem\./),
    );
  });

  it('names the text field whose logic needs a rule, and no hidden setting', async () => {
    const harness = openWithLogicWithoutRules();
    await harness.opened();

    expect(await harness.submit()).toBeNull();

    await waitFor(() =>
      expect(
        harness
          .outline()
          .find((section) => section.title === 'Configure content')?.state,
      ).toBe(`Has a problem. ${NO_RULES}`),
    );
    expect(harness.problems()).toEqual([]);
  });
});
