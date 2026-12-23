import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import addonVitest from '@storybook/addon-vitest';
import { definePreview } from '@storybook/react-vite';
import { configure } from 'storybook/test';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import { ButtonSizeByContainer } from '@codaco/fresco-ui/ContainerButtonSize';
import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';

import './preview.css';
import {
  globalTypes,
  initialGlobals,
  mirrorAddon,
  withAppI18n,
} from './i18n.ts';

/**
 * How long a play function's `waitFor`/`findBy*` may poll before giving up.
 *
 * Testing Library's default is 1000ms, and these stories mount whole stage
 * editors — a form store, a section outline, a validation pass over the entire
 * all-interfaces protocol — inside a browser tab that shares a runner with
 * thirty other files. A second is not a budget for that; it is a coin toss
 * under load, which is the shape every flake in this repo's Storybook suites
 * has taken.
 *
 * Not a sleep, and it cannot make a wrong assertion pass: `waitFor` polls a
 * real condition and still fails when the condition never holds. The only cost
 * is how long a genuinely broken story takes to go red. It lives in the
 * preview rather than a vitest setup file so that Chromatic's interaction runs
 * get the same budget.
 */
configure({ asyncUtilTimeout: 10_000 });

export default definePreview({
  // Every story is checked right to left after its play function (see
  // `mirrorAddon` in @codaco/storybook-config, first in `addons` so it runs
  // after the accessibility audit); a story that is not a layout in the
  // reading direction opts out with the `!mirror` tag and says why.
  tags: ['mirror'],
  addons: [mirrorAddon, addonDocs(), addonA11y(), addonVitest()],
  parameters: {
    // Every rule axe ships, at error level: no rule is turned off here, and a
    // story that opens a dialog is checked with the dialog open.
    a11y: {
      test: 'error',
      /**
       * A Base UI popup that is open puts focus guards around itself: spans
       * that are hidden from assistive technology and take focus only to pass
       * it on, which is how Tab walks into and out of the popup in order.
       * axe reads each as a hidden element that can be focused. They are the
       * library's, not a control of ours, so the rule passes over them and
       * still reads every other hidden element (its own selector is
       * `[aria-hidden="true"]`). Whether a guard is there when the audit runs
       * is a matter of a frame, which made a story that ends with a popup
       * open (a selected block's settings) fail now and then.
       */
      config: {
        rules: [
          {
            id: 'aria-hidden-focus',
            selector: '[aria-hidden="true"]:not([data-base-ui-focus-guard])',
          },
        ],
      },
    },
    layout: 'fullscreen',
  },
  decorators: [
    withAppI18n,
    /**
     * Outermost inside the locale, and the reason it exists is the a11y check
     * rather than the look of a story.
     *
     * Every dialog in this package fades in, and a row dialog morphs out of
     * the row that opened it through a shared `layoutId`. The a11y addon runs
     * axe the moment a play function returns, so a play that opens a dialog
     * and asserts on what is inside it would be measured while that fade is
     * still running — and axe reads the composited colour of a
     * half-transparent element. That is reported as `color-contrast`, on a
     * control whose contrast is fine: 1.01 between `#f1f0fb` text and
     * `#efeef9` behind it is not a palette, it is an element at opacity 0.
     *
     * `disableAnimationsForAutomation` is fresco-ui's own detection of a
     * driven browser — WebDriver, Chromatic, `?disableAnimations=1` — and it
     * turns off Motion, layout and `layoutId` animations included, along with
     * Base UI's animation bookkeeping, so a dialog is drawn settled on the
     * frame it opens. It does not reach plain CSS transitions; a control's
     * own short colour or focus-ring transition still runs. A person reading
     * this Storybook sees every animation as before.
     */
    (Story) => (
      <AnimationProvider disableAnimationsForAutomation>
        {/* As in Architect, which draws these editors. */}
        <ButtonSizeByContainer>
          <TooltipProvider>
            <Story />
          </TooltipProvider>
        </ButtonSizeByContainer>
      </AnimationProvider>
    ),
  ],
  globalTypes,
  initialGlobals,
});
