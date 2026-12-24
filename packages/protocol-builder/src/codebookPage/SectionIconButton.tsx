import { type ComponentProps, useId } from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import { useReadOnlyReasonId } from '../host/ReadOnlyReason.tsx';

type SectionIconButtonProps = Readonly<{
  /** What the button does and to what, for a screen reader, in English. */
  name: string;
  /** What the button does, seen as its tooltip. */
  tooltip: string;
  /**
   * Why the button is not available, which takes the place of the tooltip. The
   * button then stays focusable (aria-disabled rather than disabled), so that
   * the reason reaches keyboard and pointer users as a tooltip and screen
   * readers as its description.
   */
  unavailableReason?: string | undefined;
  onClick: () => void;
}> &
  Pick<ComponentProps<typeof IconButton>, 'icon' | 'color' | 'disabled'>;

/** A button in the heading of a section that is seen as an icon alone. */
const SectionIconButton = ({
  name,
  tooltip,
  unavailableReason,
  onClick,
  ...props
}: SectionIconButtonProps) => {
  const reasonId = useId();
  const readOnlyReasonId = useReadOnlyReasonId();
  const unavailable = unavailableReason !== undefined;
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <IconButton
              {...props}
              variant="text"
              size="sm"
              aria-label={name}
              lang="en"
              aria-disabled={unavailable || undefined}
              aria-describedby={
                readOnlyReasonId ?? (unavailable ? reasonId : undefined)
              }
              onClick={() => {
                if (!unavailable) onClick();
              }}
            />
          }
        />
        <TooltipContent className="max-w-64">
          {unavailableReason ?? tooltip}
        </TooltipContent>
      </Tooltip>
      {unavailable && (
        <span id={reasonId} hidden>
          {unavailableReason}
        </span>
      )}
    </>
  );
};

export default SectionIconButton;
