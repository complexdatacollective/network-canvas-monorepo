import { CircleHelp } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import ProgressRing from '@codaco/fresco-ui/ProgressRing';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import Eyebrow from '@codaco/fresco-ui/typography/Eyebrow';
import { useStageEdit } from '@codaco/protocol-builder/stageEdit';

import { useShownSteps } from './useShownSteps';
import { useWalkthrough } from './useWalkthrough';
import {
  openWalkthrough,
  setWalkthroughCollapsed,
  placeAmong,
  takeWalkthroughFocus,
  useWalkthroughState,
} from './walkthroughStore';

const messages = defineMessages({
  start: {
    id: 'architect.stageEditor.walkthrough.button.start',
    defaultMessage: 'Walkthrough',
    description:
      'Button beside the name of the stage being edited. It opens a step-by-step guide to the stage in a floating panel. A noun: a guided tour of the settings.',
  },
  resume: {
    id: 'architect.stageEditor.walkthrough.button.resume',
    defaultMessage: 'Resume walkthrough',
    description:
      'Label of the button beside the name of the stage being edited while the step-by-step guide to the stage is minimized. It opens the guide again at the step the researcher was on. Resume is a verb.',
  },
  progress: {
    id: 'architect.stageEditor.walkthrough.button.progress',
    defaultMessage: 'Step {index, number} of {total, number}',
    description:
      'Small heading in the tooltip of the Resume walkthrough button, above the title of the step the researcher was on. index is that step’s number and total the number of steps in the guide.',
  },
});

/**
 * Opens the stage's walkthrough, from beside the stage's name. While the
 * walkthrough is minimized it says so, with a ring for how far the researcher
 * had got, and restores it. It stays in place, unavailable, while the panel is
 * open, so that the control beside it does not move. Nothing for a stage that
 * has no walkthrough.
 */
export default function WalkthroughButton() {
  const intl = useAppIntl();
  const { identity } = useStageEdit();
  const ref = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const open = useWalkthroughState((state) => state.open);
  const collapsed = useWalkthroughState((state) => state.collapsed);
  const step = useWalkthroughState((state) => state.step);
  const steps = useWalkthrough(identity?.type)?.steps;
  const shown = useShownSteps(steps);
  const panelOpen = open && !collapsed;

  // Minimizing the walkthrough hands focus to this button, and so does closing
  // it when the control that opened it is gone. The page stays where the
  // researcher was working, even if this has been scrolled out of view.
  useEffect(() => {
    if (!panelOpen && takeWalkthroughFocus()) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [panelOpen]);

  // Offered only once its steps have loaded: a button that opened a
  // walkthrough still loading, or one that failed to, would open a panel that
  // never appears.
  if (steps === undefined || steps.length === 0) return null;

  const minimized = open && collapsed;
  const index = placeAmong(step, shown);
  const title = steps[shown[index] ?? 0]?.title ?? '';

  return (
    <Tooltip disabled={!minimized}>
      <TooltipTrigger
        render={
          <Button
            ref={ref}
            size="sm"
            color="info"
            icon={
              minimized ? (
                <ProgressRing
                  value={(index + 1) / shown.length}
                  tone="current"
                  className="size-5 shrink-0"
                />
              ) : (
                <CircleHelp aria-hidden />
              )
            }
            // Not `disabled`: that would drop the focus that comes back here
            // as the panel closes.
            aria-disabled={panelOpen || undefined}
            aria-describedby={minimized ? descriptionId : undefined}
            onClick={(event) => {
              if (panelOpen) return;
              if (minimized) setWalkthroughCollapsed(false);
              else openWalkthrough(event.currentTarget, identity?.id ?? '');
            }}
          >
            {intl.formatMessage(minimized ? messages.resume : messages.start)}
            {/* The description only: a hidden element is left out of the name.
                English, like the step title it gives: screen-reader text stays
                out of the catalogs. */}
            {minimized && (
              <span hidden id={descriptionId} lang="en">
                {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
                {`Step ${index + 1} of ${shown.length}: ${title}`}
              </span>
            )}
          </Button>
        }
      />
      <TooltipContent side="top">
        <span className="flex flex-col gap-0.5">
          <Eyebrow render={<span />}>
            {intl.formatMessage(messages.progress, {
              index: index + 1,
              total: shown.length,
            })}
          </Eyebrow>
          <span lang="en" dir="ltr" className="font-heading font-bold">
            {title}
          </span>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
