import { Plus } from 'lucide-react';

import { Button } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import { useReadOnlyReason } from '../host/ReadOnlyReason.tsx';

/** The button in the heading of a section that adds a row to the section. */
const SectionAddButton = ({
  label,
  onClick,
}: Readonly<{ label: string; onClick: () => void }>) => {
  const readOnly = useReadOnlyReason();
  return (
    <Tooltip disabled={readOnly === undefined}>
      <TooltipTrigger
        render={
          <Button
            variant="text"
            size="sm"
            icon={<Plus aria-hidden />}
            aria-disabled={readOnly !== undefined || undefined}
            aria-describedby={readOnly?.id}
            onClick={() => {
              if (readOnly === undefined) onClick();
            }}
          >
            {label}
          </Button>
        }
      />
      <TooltipContent className="max-w-64">{readOnly?.text}</TooltipContent>
    </Tooltip>
  );
};

export default SectionAddButton;
