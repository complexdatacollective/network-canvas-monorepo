import { Bar, color, Panel } from './kit.tsx';

const inset = 28;
const button = { width: 92, height: 38 };

const columns = 4;
const rows = 3;
const flag = { x: 236, y: 52, square: 18 };

const range = (length: number) => Array.from({ length }, (_, index) => index);

const point = (column: number, row: number) => {
  const wave = Math.sin((column / columns) * Math.PI * 2) * 4.5;
  const x = flag.x + column * flag.square;
  const y = flag.y + row * flag.square - wave;
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
};

/** A piece of the waving flag, with its top and bottom edges as curves. */
const cloth = (column: number, row: number, width: number, height: number) => {
  const steps = range(width * 6 + 1).map((step) => step / 6);
  const top = steps.map((step) => point(column + step, row));
  const bottom = steps.map((step) =>
    point(column + width - step, row + height),
  );
  return `M${[...top, ...bottom].join('L')}Z`;
};

const darkSquares = range(rows)
  .flatMap((row) =>
    range(columns)
      .filter((column) => (row + column) % 2 === 1)
      .map((column) => cloth(column, row, 1, 1)),
  )
  .join('');

export const FinishSession = () => (
  <Panel x={32} y={56} width={336} height={188} radius={22}>
    <Bar x={inset} y={32} width={120} height={16} />
    <Bar x={inset} y={68} width={168} height={9} />
    <Bar x={inset} y={87} width={104} height={9} />
    <g transform={`translate(${inset} 118)`}>
      <rect {...button} rx={button.height / 2} fill={color.primary} />
      <Bar x={22} y={14.5} width={48} height={9} />
    </g>

    {/* The interview shows no flag: it tells this card apart from Information. */}
    <g opacity={0.45}>
      <rect x={230} y={46} width={6} height={96} rx={3} fill={color.ink} />
      <path
        d={cloth(0, 0, columns, rows)}
        fill={color.ink}
        stroke={color.ink}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <path d={darkSquares} fill={color.surface} />
    </g>
  </Panel>
);
