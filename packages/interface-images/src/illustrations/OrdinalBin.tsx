import { Bar, color, Node, NodeDrawer, ordinalFill, Prompt } from './kit.tsx';

const COLUMN = 88.5;
const HEIGHT = 244;
const HEADER = 38;
const CORNER = 20;

const columns = [
  { x: 14, label: 42, slot: 0 },
  { x: 108.5, label: 56, slot: 2 },
  { x: 203, label: 36, target: true },
  { x: 297.5, label: 50, slot: 1 },
];

// The interview fades each column of the scale towards the background.
const fade = (value: string, index: number) =>
  `color-mix(in oklab, ${value} ${100 - (index * 100) / columns.length}%, ${color.background})`;

// The columns join into one scale, so only its outer corners are round.
const headerPath = (start: number, end: number) =>
  `M0 ${HEADER}V${start}a${start} ${start} 0 0 1 ${start} ${-start}H${COLUMN - end}a${end} ${end} 0 0 1 ${end} ${end}V${HEADER}Z`;
const bodyPath = (start: number, end: number) =>
  `M0 ${HEADER}H${COLUMN}V${HEIGHT - end}a${end} ${end} 0 0 1 ${-end} ${end}H${start}a${start} ${start} 0 0 1 ${-start} ${-start}Z`;

export const OrdinalBin = () => (
  <>
    <Prompt />
    {columns.map(({ x, label, slot, target }, index) => {
      const start = index === 0 ? CORNER : 0;
      const end = index === columns.length - 1 ? CORNER : 0;
      const body = bodyPath(start, end);
      return (
        <g key={x} transform={`translate(${x} 44)`}>
          <path
            d={headerPath(start, end)}
            style={{ fill: fade(ordinalFill, index) }}
          />
          <path d={body} style={{ fill: fade('var(--surface-1)', index) }} />
          {target && <path d={body} fill="var(--drag-over)" />}
          <Bar
            x={(COLUMN - label) / 2}
            y={HEADER / 2 - 4.5}
            width={label}
            height={9}
          />
          {slot !== undefined && <Node x={36} y={75} r={27} slot={slot} />}
        </g>
      );
    })}
    <NodeDrawer y={190} />
    {/* The person being dragged, crossing into the highlighted column. */}
    <Node x={218} y={138} r={27} slot={1} />
  </>
);
