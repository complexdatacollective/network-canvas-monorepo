import { type ComponentProps, useId } from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import { useReadOnlyReason } from '../host/ReadOnlyReason.tsx';

type SectionIconButtonProps = Readonly<{
  /**
   * What the button does and to what, for a screen reader, in English. Absent:
   * the tooltip names it.
   */
  name?: string;
  /** What the button does, seen as its tooltip. */
  tooltip: string;
  /**
   * Why the button is not available although the protocol can be changed. This,
   * or why the protocol cannot be changed, takes the place of the tooltip. The
   * button then stays focusable (aria-disabled rather than disabled), so that
   * the reason reaches keyboard and pointer users as a tooltip and screen
   * readers as its description.
   */
  unavailableReason?: string | undefined;
  onClick: () => void;
}> &
  Pick<ComponentProps<typeof IconButton>, 'icon' | 'color'> &
  Pick<ComponentProps<typeof TooltipContent>, 'side'>;

/** A button in the heading of a section that is seen as an icon alone. */
const SectionIconButton = ({
  name,
  tooltip,
  unavailableReason,
  onClick,
  side,
  ...props
}: SectionIconButtonProps) => {
  const reasonId = useId();
  const readOnly = useReadOnlyReason();
  const reason = readOnly?.text ?? unavailableReason;
  const unavailable = reason !== undefined;
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <IconButton
              {...props}
              variant="text"
              size="sm"
              aria-label={name ?? tooltip}
              lang={name === undefined ? undefined : 'en'}
              aria-disabled={unavailable || undefined}
              aria-describedby={
                readOnly?.id ?? (unavailable ? reasonId : undefined)
              }
              onClick={() => {
                if (!unavailable) onClick();
              }}
            />
          }
        />
        <TooltipContent side={side} className="max-w-64">
          {reason ?? tooltip}
        </TooltipContent>
      </Tooltip>
      {readOnly === undefined && unavailable && (
        <span id={reasonId} hidden>
          {unavailableReason}
        </span>
      )}
    </>
  );
};

export default SectionIconButton;
