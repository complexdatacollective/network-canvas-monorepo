import { Bar, color, conditionFill, edgeFill, FRAME, Panel } from './kit.tsx';

const [left, right] = [76, 206];
const [parents, children] = [70, 214];
const middle = (left + right) / 2;
const branch = 136;
const personRadius = 34;

/** Everyone outside the focused person's line of inheritance. */
const dim = (value: string) =>
  `color-mix(in oklab, ${value} 30%, ${color.background})`;

type SymbolProps = {
  x: number;
  y: number;
  r: number;
  shape?: 'circle' | 'square';
  status: 'affected' | 'willDevelop' | 'carrier' | 'unknown';
  dimmed?: boolean;
};

/** Standard pedigree notation for what is known about a person's condition. */
const StatusSymbol = ({
  x,
  y,
  r,
  shape = 'circle',
  status,
  dimmed = false,
}: SymbolProps) => {
  const outline = Math.max(3, r * 0.15);
  const inner = r - outline / 2;
  const ink = dimmed ? dim(conditionFill) : conditionFill;
  const surface = dimmed ? dim(color.ink) : color.ink;
  const style = {
    fill: status === 'affected' ? ink : surface,
    stroke: ink,
    strokeWidth: outline,
  };
  return (
    <g transform={`translate(${x} ${y})`}>
      {shape === 'circle' ? (
        <circle r={inner} style={style} />
      ) : (
        <rect
          x={-inner}
          y={-inner}
          width={inner * 2}
          height={inner * 2}
          rx={r * 0.18}
          style={style}
        />
      )}
      {status === 'willDevelop' && (
        <path d={`M0 ${-inner}V${inner}`} style={style} />
      )}
      {status === 'carrier' &&
        [-0.46, 0, 0.46].map((offset) => {
          const half = inner * Math.sqrt(1 - offset ** 2);
          return (
            <path
              key={offset}
              d={`M${-half} ${inner * offset}H${half}`}
              style={style}
            />
          );
        })}
    </g>
  );
};

const people = [
  { x: left, y: parents, shape: 'square', status: 'affected' },
  { x: right, y: parents, status: 'unknown', dimmed: true },
  { x: left, y: children, shape: 'square', status: 'unknown', dimmed: true },
  { x: right, y: children, status: 'carrier' },
] satisfies Omit<SymbolProps, 'r'>[];

const line = {
  fill: 'none',
  strokeWidth: 6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** The key fills the right edge of the screen, so it is drawn to the frame. */
const key = { x: 298, y: FRAME.y, height: FRAME.height, radius: 0 };
const keyWidth = FRAME.x + FRAME.width - key.x;

const keyRows = [
  { y: 84, status: 'affected', width: 42 },
  { y: 120, status: 'willDevelop', width: 46 },
  { y: 156, status: 'carrier', width: 38 },
  { y: 192, status: 'unknown', width: 28 },
] as const;

export const NarrativePedigree = () => (
  <>
    <path
      {...line}
      style={{ stroke: dim(edgeFill(0)) }}
      d={`M${middle} ${parents}H${right}M${middle} ${branch}H${left}V${children}`}
    />
    <path
      {...line}
      stroke={edgeFill(0)}
      d={`M${left} ${parents}H${middle}V${branch}H${right}V${children}`}
    />
    {people.map((person) => (
      <g key={`${person.x} ${person.y}`}>
        <StatusSymbol {...person} r={personRadius} />
        <Bar
          x={person.x - 22}
          y={person.y + personRadius + 7}
          width={44}
          height={8}
        />
      </g>
    ))}
    {/* The focused person is marked with an arrow above their symbol. */}
    <path
      transform={`translate(${right} ${children - personRadius})`}
      d="M0 0L-13 -17H13Z"
      fill={color.ink}
    />

    <Panel {...key} width={keyWidth}>
      <Bar x={16} y={24} width={40} height={11} />
      <rect
        y={52}
        width={keyWidth}
        height={3}
        fill={color.ink}
        fillOpacity={0.35}
      />
      {keyRows.map(({ y, status, width }) => (
        <g key={status}>
          <StatusSymbol x={30} y={y} r={14} status={status} />
          <Bar x={54} y={y - 4} width={width} height={8} />
        </g>
      ))}
    </Panel>
  </>
);
