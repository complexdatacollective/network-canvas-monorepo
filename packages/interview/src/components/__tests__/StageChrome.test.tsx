import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ToolbarButton } from '@codaco/fresco-ui/SegmentedToolbar';

import {
  type DynamicValueScope,
  RestoreDynamicValueScope,
  useDynamicValueSources,
} from '../../dynamicValues/DynamicValueScope';
import { StandaloneStageChrome } from '../../storybook-support/StandaloneStageChrome';
import { StageChrome } from '../StageChrome';

const stageScope: DynamicValueScope = {
  sources: {
    intrinsics: { now: new Date(0) },
    attributes: { ego: { name: 'Ada' } },
    labels: {},
    variablesFor: () => undefined,
  },
  showsValues: true,
};

function EgoName({ testId }: { testId: string }) {
  const sources = useDynamicValueSources();
  const name = sources?.attributes.ego?.name;
  return (
    <span data-testid={testId}>
      {typeof name === 'string' ? name : 'no values'}
    </span>
  );
}

describe('StageChrome', () => {
  it('keeps the dynamic values of the stage that placed the content', () => {
    // The bottom row is rendered outside the stage's scope, as the
    // navigation is in an interview.
    render(
      <StandaloneStageChrome>
        <RestoreDynamicValueScope scope={stageScope}>
          <StageChrome zone="bottomCentre">
            <EgoName key="centre" testId="centre" />
          </StageChrome>
          <StageChrome zone="cluster">
            <ToolbarButton key="segment">
              <EgoName testId="segment" />
            </ToolbarButton>
          </StageChrome>
        </RestoreDynamicValueScope>
      </StandaloneStageChrome>,
    );

    expect(screen.getByTestId('centre')).toHaveTextContent('Ada');
    expect(screen.getByTestId('segment')).toHaveTextContent('Ada');
  });
});
