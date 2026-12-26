import { memo } from 'react';

import { addKey } from './AddStageButton.tsx';
import { linePath, type MapDrawing } from './layout.ts';

type MapLinesProps = Readonly<{
  drawing: MapDrawing;
  /** The lines that lead to or from the item under the pointer. */
  lit: ReadonlySet<string>;
  /** The lines that a stage can be added to now. */
  open: ReadonlySet<string>;
}>;

/** The paths between the items. The items themselves describe them. */
function MapLines({ drawing, lit, open }: MapLinesProps) {
  const { edges, joins, width, height } = drawing;
  // A line that is lit is drawn over the others.
  const ordered = edges.toSorted(
    (a, b) => Number(lit.has(a.id)) - Number(lit.has(b.id)),
  );
  const start = edges.find(({ from }) => from === undefined)?.points[0];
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
          <g key={id}>
            <path
              d={path}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={
                lit.has(id)
                  ? 'stroke-primary stroke-8'
                  : 'stroke-neon-coral stroke-6'
              }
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
          </g>
        );
      })}
      {start !== undefined && (
        <circle cx={start[0]} cy={start[1]} r={8} className="fill-neon-coral" />
      )}
      {joins.map(([x, y]) => (
        <circle
          key={`${x}:${y}`}
          cx={x}
          cy={y}
          r={8}
          className="fill-neon-coral"
        />
      ))}
    </svg>
  );
}

export default memo(MapLines);
