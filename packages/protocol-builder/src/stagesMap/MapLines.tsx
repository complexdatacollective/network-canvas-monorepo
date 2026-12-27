import { motion } from 'motion/react';
import { memo } from 'react';

import { cx } from '@codaco/fresco-ui/utils/cva';

import { linePath, type MapDrawing } from './layout.ts';
import { addKey } from './mapElements.ts';
import { joinKey } from './reveal.ts';

type MapLinesProps = Readonly<{
  drawing: MapDrawing;
  /** The line that has the pointer or the focus. */
  lit: string | null;
  /** The lines that a stage can be added to now. */
  open: ReadonlySet<string>;
  /** How long each line waits before it appears, while the map is revealed. */
  delays: ReadonlyMap<string, number> | null;
}>;

/** The paths between the items. The items themselves describe them. */
function MapLines({ drawing, lit, open, delays }: MapLinesProps) {
  const { edges, joins, width, height } = drawing;
  // A line that is lit is drawn over the others.
  const ordered = edges.toSorted(
    (a, b) => Number(a.id === lit) - Number(b.id === lit),
  );
  const first = edges.find(({ from }) => from === undefined);
  const start = first?.points[0];
  const appear = (key: string) => ({
    initial: delays === null ? false : { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: 0.3, delay: delays?.get(key) ?? 0 },
  });
  return (
    <svg
      aria-hidden
      width={width}
      height={height}
      fill="none"
      className="pointer-events-none absolute inset-0 z-1 overflow-visible"
    >
      {ordered.map(({ id, points }) => {
        const path = linePath(points);
        return (
          <motion.g key={id} {...appear(addKey(id))}>
            <path
              d={path}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cx(
                'stroke-6',
                id === lit ? 'stroke-primary-ink' : 'stroke-neon-coral',
              )}
            />
            {open.has(id) && (
              <path
                d={path}
                data-map-key={addKey(id)}
                stroke="transparent"
                strokeWidth={40}
                className="[pointer-events:stroke]"
              />
            )}
          </motion.g>
        );
      })}
      {first !== undefined && start !== undefined && (
        <motion.circle
          {...appear(addKey(first.id))}
          cx={start[0]}
          cy={start[1]}
          r={8}
          className="fill-neon-coral"
        />
      )}
      {joins.map((join) => (
        <motion.circle
          key={joinKey(join)}
          {...appear(joinKey(join))}
          cx={join[0]}
          cy={join[1]}
          r={8}
          className="fill-neon-coral"
        />
      ))}
    </svg>
  );
}

export default memo(MapLines);
