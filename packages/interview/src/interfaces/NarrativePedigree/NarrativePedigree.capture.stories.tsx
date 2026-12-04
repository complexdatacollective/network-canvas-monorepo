import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import CaptureStory, {
  type CaptureParameters,
} from '../../storybook-support/CaptureStory';
import { buildComprehensivePedigree } from './comprehensivePedigreeFixture';

/**
 * Screenshot-capture story for the NarrativePedigree interface. Consumed by the
 * @codaco/interface-images generation pipeline.
 *
 * NarrativePedigree is a read-only view that overlays disease status onto a
 * pedigree collected by a FamilyPedigree source stage, so the build seeds the
 * populated multi-disease pedigree and the capture lands on the NarrativePedigree
 * stage itself (step index 1; the FamilyPedigree source is stage 0). The
 * multi-disease network renders the sticker view, picturing the genetics overlay.
 *
 * showAtRisk is passed explicitly so the captured image is pinned to the at-risk
 * overlay — the richest symbol coverage — regardless of the builder's default,
 * keeping the generated interface image stable. The pedigree is participant-reachable
 * (no MRT branch).
 */
const build = () => buildComprehensivePedigree(1, true);

const meta: Meta = {
  title: 'Capture/NarrativePedigree',
  tags: ['capture'],
  parameters: {
    layout: 'fullscreen',
    capture: { interface: 'NarrativePedigree' } satisfies CaptureParameters,
  },
};

export default meta;

export const Capture: StoryObj = {
  // The condition picker is a segment of the navigation, so the navigation
  // stays mounted for the play function to choose a condition with it.
  render: () => <CaptureStory build={build} currentStep={1} showNavigation />,
  // Haemophilia A is selected so the pictured pedigree carries the notation:
  // affected uncles, a grandmother who carries it, and the possible carriers
  // and possibly affected relatives down to the participant's children.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByTestId('narrative-pedigree-condition'),
    );
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole(
        'menuitemradio',
        {
          name: 'Haemophilia A',
        },
      ),
    );
    await expect(
      canvas.getByTestId('narrative-pedigree-condition'),
    ).toHaveAccessibleName('Haemophilia A');
    // The picker's button takes focus back once a choice is made; the
    // picture shouldn't carry its focus ring.
    canvas.getByTestId('narrative-pedigree-condition').blur();
  },
};
