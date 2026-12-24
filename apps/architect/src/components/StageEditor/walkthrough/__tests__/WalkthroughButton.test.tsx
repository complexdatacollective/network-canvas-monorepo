import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import StageTitle from '@codaco/protocol-builder/stagePage/StageTitle';
import { renderStageEditor } from '@codaco/protocol-builder/testing/renderStageEditor';

import WalkthroughButton from '../WalkthroughButton';
import {
  closeWalkthrough,
  goToWalkthroughStep,
  setWalkthroughCollapsed,
} from '../walkthroughStore';

/**
 * The button beside the stage's name that opens its walkthrough. The panel is
 * drawn elsewhere on the page, so its own controls are stood in for by the
 * store they write to.
 */
describe('the Walkthrough button', () => {
  afterEach(() => {
    act(() => closeWalkthrough({ restoreFocus: false }));
  });

  const openWithWalkthrough = async () => {
    renderStageEditor({
      stageId: 'information-1',
      sections: <></>,
      header: () => (
        <StageTitle
          walkthrough={<WalkthroughButton />}
          heightVariable="--stage-title-height"
        />
      ),
    });
    return screen.findByRole('button', { name: 'Walkthrough' });
  };

  it('stays in place, unavailable, while the walkthrough is open', async () => {
    const button = await openWithWalkthrough();
    fireEvent.click(button);

    expect(screen.getByRole('button', { name: 'Walkthrough' })).toBe(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });

  it('takes focus back when the walkthrough closes', async () => {
    const button = await openWithWalkthrough();
    fireEvent.click(button);
    act(() => closeWalkthrough());

    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute('aria-disabled');
  });

  it('resumes a minimized walkthrough, and says how far it had got', async () => {
    const button = await openWithWalkthrough();
    fireEvent.click(button);
    act(() => {
      goToWalkthroughStep(1);
      setWalkthroughCollapsed(true);
    });

    expect(button).toHaveAccessibleName('Resume walkthrough');
    expect(button).toHaveAccessibleDescription(/^Step 2 of \d+: \S/);
    expect(button).toHaveFocus();

    fireEvent.click(button);
    expect(button).toHaveAccessibleName('Walkthrough');
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });
});
