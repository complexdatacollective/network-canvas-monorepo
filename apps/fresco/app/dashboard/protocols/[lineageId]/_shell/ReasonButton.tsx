'use client';

import { type ComponentProps, useId } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

/**
 * A button that stays in the tab order while it is unavailable, and says why
 * in a tooltip and in its description.
 */
export default function ReasonButton({
  unavailable,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Button>, 'disabled'> & {
  /** Why the button does nothing now, or null when it works. */
  unavailable: string | null;
}) {
  const reasonId = useId();
  const isUnavailable = unavailable !== null;
  // The same elements in both states, so that the button keeps its focus.
  return (
    <>
      <Tooltip disabled={!isUnavailable}>
        <TooltipTrigger
          render={
            <Button
              {...props}
              aria-disabled={isUnavailable || undefined}
              aria-describedby={isUnavailable ? reasonId : undefined}
              onClick={isUnavailable ? undefined : onClick}
            />
          }
        />
        <TooltipContent>{unavailable}</TooltipContent>
      </Tooltip>
      {isUnavailable && (
        <span id={reasonId} hidden>
          {unavailable}
        </span>
      )}
    </>
  );
}
