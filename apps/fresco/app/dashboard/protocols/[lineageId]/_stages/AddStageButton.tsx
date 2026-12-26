import { Plus } from 'lucide-react';

import { cx } from '@codaco/fresco-ui/utils/cva';
import type { InsertSpot } from '~/lib/protocol-editing/map/spots';

export const addKey = (edgeId: string) => `add:${edgeId}`;

/** The button on a line that adds a stage there. It is shown while the pointer
 * is on the line, and when it has the focus. */
export default function AddStageButton({
  spot,
  label,
  isTabStop,
  isShown,
  onAdd,
}: Readonly<{
  spot: InsertSpot;
  label: string;
  isTabStop: boolean;
  isShown: boolean;
  onAdd: (position: number) => void;
}>) {
  const key = addKey(spot.edgeId);
  return (
    <span
      data-map-key={key}
      data-map-grab=""
      className={cx(
        'absolute z-4 flex size-7 items-center justify-center group-data-far/map:pointer-events-none group-data-far/map:not-focus-within:opacity-0 focus-within:opacity-100',
        !isShown && 'pointer-events-none opacity-0',
      )}
      style={{
        left: spot.x - 14,
        top: spot.y - 14,
        transform: 'scale(max(1, 1 / var(--map-scale, 1)))',
      }}
    >
      <button
        type="button"
        data-map-main=""
        tabIndex={isTabStop ? 0 : -1}
        aria-label={label}
        onClick={() => onAdd(spot.position)}
        className="focusable bg-surface text-primary ring-primary flex size-6 cursor-pointer items-center justify-center rounded-full ring-2"
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </span>
  );
}
