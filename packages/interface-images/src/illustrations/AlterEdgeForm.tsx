import { Bar, color, Control, Edge, Node, Panel } from './kit.tsx';

const from = { x: 140, y: 60 };
const to = { x: 260, y: 60 };
const inset = 24;
const cardWidth = 288;
const fieldWidth = cardWidth - inset * 2;

const options = [
  { y: 11, width: 112, checked: true },
  { y: 36, width: 84, checked: false },
];

export const AlterEdgeForm = () => (
  <>
    {/* The tab that joins the pair to the top of the card. */}
    <path
      d="M101.5 116V112A10 10 0 0 0 108.3 94.6A47 47 0 0 1 140 13H260A47 47 0 0 1 291.7 94.6A10 10 0 0 0 298.5 112V116Z"
      fill={color.surface}
    />
    <Edge from={from} to={to} width={10} />
    <Node {...from} r={38} slot={0} />
    <Node {...to} r={38} slot={1} />
    <Panel x={56} y={112} width={cardWidth} height={175}>
      <Bar x={inset} y={20} width={96} height={8} />
      <Control x={inset} y={34} width={fieldWidth} height={30}>
        <Bar x={16} y={11} width={104} height={8} />
      </Control>
      <Bar x={inset} y={76} width={132} height={8} />
      <Control x={inset} y={90} width={fieldWidth} height={65} radius={18}>
        {options.map(({ y, width, checked }) => (
          <g key={y} transform={`translate(16 ${y})`}>
            <rect
              x={1.5}
              y={1.5}
              width={15}
              height={15}
              rx={4.5}
              fill={checked ? color.primary : color.input}
              stroke={checked ? color.primary : color.ink}
              strokeOpacity={checked ? 1 : 0.4}
              strokeWidth={3}
            />
            {checked && (
              <path
                d="M5 9.5L8 12.5L13.5 6"
                fill="none"
                stroke={color.ink}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            <Bar x={28} y={5} width={width} height={8} />
          </g>
        ))}
      </Control>
    </Panel>
  </>
);
