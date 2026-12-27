import {
  Bar,
  CanvasBackground,
  type CanvasIllustrationProps,
  color,
  Edge,
  edgeFill,
  Node,
  Panel,
  Radio,
} from './kit.tsx';

const topLeft = { x: 206, y: 62 };
const topRight = { x: 314, y: 58 };
const shared = { x: 258, y: 142 };
const right = { x: 344, y: 168 };
const bottomRight = { x: 278, y: 238 };
const bottomLeft = { x: 140, y: 234 };

const groups = [
  { fill: 'var(--cat-1)', members: [topLeft, topRight, shared] },
  { fill: 'var(--cat-2)', members: [shared, right, bottomRight] },
];

const nodes = [
  { ...topLeft, slot: 0, selected: false },
  { ...topRight, slot: 1, selected: true },
  { ...shared, slot: 2, selected: true },
  { ...right, slot: 0, selected: false },
  { ...bottomRight, slot: 1, selected: false },
  { ...bottomLeft, slot: 2, selected: true },
];

export const Narrative = ({
  background = 'circles',
}: CanvasIllustrationProps) => (
  <>
    {/* The circles sit to the side of the panel. */}
    <CanvasBackground setting={background} x={238} />
    {groups.map(({ fill, members }) => (
      <path
        key={fill}
        d={`M${members.map(({ x, y }) => `${x} ${y}`).join('L')}Z`}
        fill={fill}
        stroke={fill}
        strokeWidth={78}
        strokeLinejoin="round"
        opacity={0.55}
      />
    ))}
    <Edge from={topLeft} to={shared} />
    <Edge from={topRight} to={right} slot={1} />
    <Edge from={shared} to={bottomLeft} slot={2} />
    {nodes.map((node) => (
      <Node key={`${node.x}-${node.y}`} {...node} />
    ))}
    <Panel x={15} y={18} width={134} height={170} radius={18}>
      <path
        d="M23 14L16 21L23 28M111 14L118 21L111 28"
        fill="none"
        stroke={color.ink}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Bar x={38} y={16.5} width={58} height={9} />
      {[40, 74, 108].map((y) => (
        <rect
          key={y}
          x={14}
          y={y}
          width={106}
          height={2}
          fill={color.ink}
          fillOpacity={0.2}
        />
      ))}
      {/* The highlighted attribute, a link and the groups. */}
      <Radio x={24} y={58} checked />
      <Bar x={44} y={54} width={58} height={8} />
      <rect x={14} y={89.5} width={20} height={5} rx={2.5} fill={edgeFill(0)} />
      <Bar x={44} y={88} width={66} height={8} />
      {groups.map(({ fill }, index) => (
        <g key={fill} transform={`translate(0 ${126 + index * 24})`}>
          <circle cx={24} r={8} fill={fill} />
          <Bar x={44} y={-4} width={index === 0 ? 50 : 62} height={8} />
        </g>
      ))}
    </Panel>
  </>
);
