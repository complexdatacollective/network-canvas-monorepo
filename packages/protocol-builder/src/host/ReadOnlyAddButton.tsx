import { Plus } from 'lucide-react';
import type { Ref } from 'react';

import { Button, type ButtonProps } from '@codaco/fresco-ui/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import { useReadOnlyReason } from './ReadOnlyReason.tsx';

type ReadOnlyAddButtonProps = Readonly<{
  label: string;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
}> &
  Pick<ButtonProps, 'variant' | 'size'>;

/**
 * A button that adds something to the protocol. While the protocol can only be
 * read, it stays focusable and says why it is not available.
 */
const ReadOnlyAddButton = ({
  label,
  onClick,
  ref,
  variant = 'text',
  size = 'sm',
}: ReadOnlyAddButtonProps) => {
  const readOnly = useReadOnlyReason();
  return (
    <Tooltip disabled={readOnly === undefined}>
      <TooltipTrigger
        render={
          <Button
            ref={ref}
            variant={variant}
            size={size}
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

export default ReadOnlyAddButton;
