import { Redacted } from 'effect';

import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ResourceChoiceCardProps } from './ResourceChoiceCard.tsx';
import ResourcePreviewBand from './ResourcePreviewBand.tsx';

/** A small choice of one resource: its picture over its name. */
export default function ResourceChoiceTile({
  descriptor,
  current,
  onSelect,
  disabled = false,
}: ResourceChoiceCardProps) {
  const name = Redacted.value(descriptor.name);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-current={current ? 'true' : undefined}
      onClick={() => onSelect(descriptor)}
      title={name}
      className={cx(
        'focusable flex w-full min-w-0 cursor-pointer flex-col items-center gap-2 rounded border-2 border-current/15 p-3 text-sm',
        'transition-[border-color,background-color] duration-200 motion-reduce:transition-none',
        'aria-current:border-primary enabled:hover:border-current/40 enabled:hover:bg-current/5',
        'disabled:cursor-not-allowed disabled:opacity-50',
      )}
    >
      <ResourcePreviewBand
        descriptor={descriptor}
        shape="tile"
        presentational
      />
      <span className="line-clamp-2 w-full text-center wrap-anywhere">
        {name}
      </span>
    </button>
  );
}
