import {
  Bar,
  CanvasBackground,
  type CanvasIllustrationProps,
  color,
  Control,
  Edge,
  Node,
  Panel,
} from './kit.tsx';

const top = { x: 282, y: 60 };
const right = { x: 344, y: 134 };
const lowerRight = { x: 298, y: 220 };
const bottom = { x: 204, y: 240 };
const left = { x: 138, y: 172 };

// The Select tool is left out: its icon is a cursor.
const tools = [
  { y: 88, icon: 'M-9 0H9M0 -9V9', active: true },
  {
    y: 144,
    icon: 'M-2.5 1.5A5.6 5.6 0 0 0 5.5 2L9 -1.5A5.6 5.6 0 0 0 1 -9.5L-1 -7.5M2.5 -1.5A5.6 5.6 0 0 0 -5.5 -2L-9 1.5A5.6 5.6 0 0 0 -1 9.5L1 7.5',
    active: false,
  },
  {
    y: 212,
    icon: 'M0 -10Q1.5 -1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5 -10 0Q-1.5 -1.5 0 -10Z',
    active: false,
  },
];

export const NetworkComposer = ({
  background = 'circles',
}: CanvasIllustrationProps) => (
  <>
    {/* The circles sit clear of the toolbar. */}
    <CanvasBackground setting={background} x={238} />
    <Edge from={top} to={right} />
    <Edge from={right} to={lowerRight} slot={1} />
    <Edge from={lowerRight} to={bottom} />
    <Edge from={bottom} to={left} slot={2} />
    <Node {...top} slot={0} />
    <Node {...right} slot={1} />
    <Node {...lowerRight} slot={2} />
    <Node {...bottom} slot={1} />
    <Node {...left} slot={0} />

    <rect
      x={15}
      y={57}
      width={56}
      height={186}
      rx={28}
      fill={color.surface}
      stroke={color.ink}
      strokeOpacity={0.35}
      strokeWidth={3}
    />
    <rect
      x={33}
      y={176.5}
      width={20}
      height={3}
      fill={color.ink}
      fillOpacity={0.35}
    />
    {tools.map(({ y, icon, active }) => (
      <g key={y} transform={`translate(43 ${y})`}>
        {active && <circle r={23} fill={color.ink} />}
        <path
          d={icon}
          transform="scale(1.1)"
          fill="none"
          stroke={active ? color.background : color.ink}
          strokeWidth={active ? 4.5 : 3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    ))}
    {/* The field for the new person's name, which opens beside the tool. */}
    <Panel
      x={78}
      y={58}
      width={140}
      height={60}
      radius={20}
      fill={color.background}
    />
    <Panel x={82} y={62} width={132} height={52} radius={17}>
      <Control x={9} y={9} width={114} height={34} radius={12} active>
        <Bar x={14} y={13} width={58} height={8} />
      </Control>
    </Panel>
  </>
);
