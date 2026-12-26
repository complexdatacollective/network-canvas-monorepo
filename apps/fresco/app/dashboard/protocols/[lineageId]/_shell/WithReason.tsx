'use client';

import { type MouseEventHandler, type ReactElement, useId } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

type ControlProps = Readonly<{
  'aria-disabled': true | undefined;
  'aria-describedby': string | undefined;
  'onClick': MouseEventHandler<HTMLButtonElement> | undefined;
}>;

/**
 * Keeps a button in the tab order while it is unavailable, and says why in a
 * tooltip and in its description.
 */
export default function WithReason({
  unavailable,
  onClick,
  children,
}: Readonly<{
  /** Why the button does nothing now, or null when it works. */
  unavailable: string | null;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  children: (props: ControlProps) => ReactElement;
}>) {
  const reasonId = useId();
  const isUnavailable = unavailable !== null;
  // The same elements in both states, so that the button keeps its focus.
  return (
    <>
      <Tooltip disabled={!isUnavailable}>
        <TooltipTrigger
          render={children({
            'aria-disabled': isUnavailable || undefined,
            'aria-describedby': isUnavailable ? reasonId : undefined,
            'onClick': isUnavailable ? undefined : onClick,
          })}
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
