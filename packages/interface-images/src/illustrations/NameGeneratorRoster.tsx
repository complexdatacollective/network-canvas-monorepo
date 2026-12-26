import { Bar, color, Control, Node, Panel, Prompt } from './kit.tsx';

const CARD = { width: 152, height: 52 };

const nodes = [
  { x: 261, y: 94, slot: 0 },
  { x: 331, y: 94, slot: 1 },
  { x: 261, y: 160, slot: 2 },
  { x: 331, y: 160, slot: 0 },
];

const DataCard = () => (
  <>
    <rect {...CARD} rx={13} fill={color.ink} />
    <path
      d="M0 23H152V39A13 13 0 0 1 139 52H13A13 13 0 0 1 0 39Z"
      fill={color.background}
      fillOpacity={0.16}
    />
    <Bar x={14} y={9} width={76} height={8} fill={color.background} />
    <Bar x={14} y={34} width={30} fill={color.background} />
    <Bar x={54} y={34} width={62} fill={color.background} />
  </>
);

export const NameGeneratorRoster = () => (
  <>
    <Prompt />
    <Panel x={16} y={48} width={176} height={240}>
      <Control x={12} y={12} width={152} height={34}>
        <g
          fill="none"
          stroke={color.ink}
          strokeWidth={3.5}
          strokeLinecap="round"
        >
          <circle cx={20} cy={16} r={6} />
          <path d="M24.5 20.5L29 25" />
        </g>
        <Bar x={40} y={13} width={60} height={8} />
      </Control>
      {[56, 116].map((y) => (
        <g key={y} transform={`translate(12 ${y})`}>
          <DataCard />
        </g>
      ))}
      <rect
        x={12}
        y={176}
        {...CARD}
        rx={13}
        fill={color.ink}
        fillOpacity={0.12}
      />
    </Panel>
    <rect
      x={210}
      y={50}
      width={172}
      height={236}
      rx={14}
      fill={color.accent}
      fillOpacity={0.3}
      stroke={color.accent}
      strokeWidth={4}
    />
    {nodes.map((node) => (
      <Node key={`${node.x}-${node.y}`} {...node} />
    ))}
    <g transform="translate(154 224) rotate(-5) scale(1.1)">
      <rect
        x={-1}
        y={5}
        {...CARD}
        rx={13}
        fill={color.background}
        fillOpacity={0.55}
      />
      <DataCard />
    </g>
  </>
);
