'use client';

import type { ComponentProps } from 'react';

import { Button } from '@codaco/fresco-ui/Button';

import WithReason from './WithReason';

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
  return (
    <WithReason unavailable={unavailable} onClick={onClick}>
      {(reasonProps) => <Button {...props} {...reasonProps} />}
    </WithReason>
  );
}
