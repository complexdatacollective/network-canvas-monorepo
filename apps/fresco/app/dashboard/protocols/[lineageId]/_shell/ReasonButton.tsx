'use client';

import { useId } from 'react';

import { Button, type ButtonProps } from '@codaco/fresco-ui/Button';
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
}: Omit<ButtonProps, 'disabled'> & {
  /** Why the button does nothing now, or null when it works. */
  unavailable: string | null;
}) {
  const reasonId = useId();
  if (unavailable === null) return <Button {...props} onClick={onClick} />;
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button {...props} aria-disabled aria-describedby={reasonId} />
          }
        />
        <TooltipContent>{unavailable}</TooltipContent>
      </Tooltip>
      <span id={reasonId} hidden>
        {unavailable}
      </span>
    </>
  );
}
