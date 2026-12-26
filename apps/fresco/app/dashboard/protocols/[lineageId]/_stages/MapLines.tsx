import { memo } from 'react';

import { cx } from '@codaco/fresco-ui/utils/cva';
import { linePath, type MapDrawing } from '~/lib/protocol-editing/map/layout';

import { addKey } from './AddStageButton';

const LINE = 'color-mix(in oklab, var(--text) 62%, var(--background))';

const Arrow = ({
  id,
  fill,
  width,
  height,
}: Readonly<{ id: string; fill: string; width: number; height: number }>) => (
  <marker
    id={id}
    viewBox="0 0 10 12"
    refX={10}
    refY={6}
    markerWidth={width}
    markerHeight={height}
    markerUnits="userSpaceOnUse"
    orient="auto"
  >
    <path d="M0 0L10 6L0 12Z" fill={fill} />
  </marker>
);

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
      <defs>
        <Arrow id="map-arrow" fill={LINE} width={9} height={11} />
        <Arrow
          id="map-arrow-lit"
          fill="var(--primary)"
          width={11}
          height={14}
        />
      </defs>
      {ordered.map(({ id, points, isMain, hasArrow }) => {
        const isLit = lit.has(id);
        const path = linePath(points);
        const arrow = isLit ? 'url(#map-arrow-lit)' : 'url(#map-arrow)';
        return (
          <g key={id}>
            <path
              d={path}
              strokeLinejoin="round"
              className={cx(
                isLit
                  ? 'stroke-primary stroke-[3.5]'
                  : 'stroke-[color-mix(in_oklab,var(--text)_50%,var(--background))]',
                !isLit && (isMain ? 'stroke-3' : 'stroke-[2.5]'),
              )}
              markerEnd={hasArrow ? arrow : undefined}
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
        <circle cx={start[0]} cy={start[1]} r={5} fill={LINE} />
      )}
      {joins.map(([x, y]) => (
        <circle key={`${x}:${y}`} cx={x} cy={y} r={4.5} fill={LINE} />
      ))}
    </svg>
  );
}

export default memo(MapLines);
