import { Trash2 } from 'lucide-react';
import { useId } from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

/**
 * Deletes a section, or says why it cannot be deleted. An unavailable button
 * stays focusable (aria-disabled rather than disabled), so its reason reaches
 * keyboard and pointer users as a tooltip and screen readers as its
 * description.
 */
const SectionDeleteButton = ({
  label,
  blockedReason,
  disabled,
  onDelete,
}: Readonly<{
  label: string;
  /** What to do first, while something uses the section. */
  blockedReason: string | undefined;
  /** The protocol can only be read. */
  disabled: boolean;
  onDelete: () => void;
}>) => {
  const reasonId = useId();
  const blocked = blockedReason !== undefined;
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <IconButton
              size="sm"
              color="destructive"
              icon={<Trash2 aria-hidden />}
              aria-label={label}
              disabled={disabled}
              aria-disabled={blocked || undefined}
              aria-describedby={blocked ? reasonId : undefined}
              onClick={() => {
                if (!blocked) onDelete();
              }}
            />
          }
        />
        <TooltipContent className="max-w-64">
          {blockedReason ?? label}
        </TooltipContent>
      </Tooltip>
      {blocked && (
        <span id={reasonId} hidden>
          {blockedReason}
        </span>
      )}
    </>
  );
};

export default SectionDeleteButton;
