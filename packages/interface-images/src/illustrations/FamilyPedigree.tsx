import { Bar, color, edgeFill, Node, Panel } from './kit.tsx';

const [left, centre, right] = [146, 251, 356];
const [grandparents, parents, child] = [45, 150, 255];
const siblingsMiddle = (left + centre) / 2;
const partnersMiddle = (centre + right) / 2;
const siblingBar = (grandparents + parents) / 2;
const nodeRadius = 22;

const undo = 'M-10 -4H4A8.5 8.5 0 0 1 4 13H-7M-4 -11L-11 -4L-4 3';

// The first tool, for selecting, is left out: its icon is a cursor.
const tools = [
  { name: 'connect', y: 77, icon: 'M0 -10L-10 0H10L0 10' },
  {
    name: 'disconnect',
    y: 121,
    icon: 'M7.8 .3L9.8 -1.7A5.75 5.75 0 0 0 1.7 -9.8L-.3 -7.8M-7.8 -.3L-9.8 1.7A5.75 5.75 0 0 0 -1.7 9.8L.3 7.8M-5 -12V-8.8M-12 -5H-8.8M5 12V8.8M12 5H8.8',
  },
  { name: 'undo', y: 179, icon: undo },
  { name: 'redo', y: 223, icon: undo, mirrored: true },
];

const connectorEnds = [
  [0, -10],
  [-10, 0],
  [10, 0],
  [0, 10],
] as const;

/** The buttons that add a parent, a sibling, a partner or a child. */
const relatives = [
  { name: 'parent', x: 0, y: -46 },
  { name: 'sibling', x: -46, y: 0 },
  { name: 'partner', x: 46, y: 0 },
  { name: 'child', x: 0, y: 46 },
];

export const FamilyPedigree = () => (
  <>
    <Panel x={290} y={14} width={96} height={50}>
      <Bar x={15} y={14} width={66} height={8} />
      <Bar x={26} y={28} width={44} height={8} />
    </Panel>

    <path
      d={`M${left} ${grandparents}H${centre}M${siblingsMiddle} ${grandparents}V${siblingBar}M${left} ${parents}V${siblingBar}H${centre}V${parents}H${right}M${partnersMiddle} ${parents}V${child}`}
      fill="none"
      stroke={edgeFill(0)}
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <Node x={left} y={grandparents} r={nodeRadius} />
    <Node x={centre} y={grandparents} r={nodeRadius} shape="square" />
    <Node x={left} y={parents} r={nodeRadius} shape="square" />
    <Node x={centre} y={parents} r={nodeRadius} />
    <Node x={right} y={parents} r={nodeRadius} />
    <Node x={partnersMiddle} y={child} r={nodeRadius} shape="square" />

    <g transform={`translate(${left} ${parents})`}>
      {relatives.map(({ name, x, y }) => (
        <g key={name} transform={`translate(${x} ${y})`}>
          <circle r={16.5} fill={color.ink} />
          <Bar
            x={-10}
            y={-5.5}
            width={20}
            height={4.5}
            fill={color.background}
          />
          <Bar x={-6} y={2} width={12} height={4.5} fill={color.background} />
        </g>
      ))}
    </g>

    <rect
      x={15}
      y={46}
      width={56}
      height={208}
      rx={28}
      fill={color.surface}
      stroke={color.ink}
      strokeOpacity={0.35}
      strokeWidth={3}
    />
    <rect
      x={33}
      y={148.5}
      width={20}
      height={3}
      fill={color.ink}
      fillOpacity={0.35}
    />
    {tools.map(({ name, y, icon, mirrored }) => (
      <g
        key={name}
        transform={`translate(43 ${y})${mirrored ? ' scale(-1 1)' : ''}`}
      >
        <path
          d={icon}
          fill="none"
          stroke={color.ink}
          strokeWidth={3.3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {name === 'connect' &&
          connectorEnds.map(([cx, cy]) => (
            <circle
              key={`${cx} ${cy}`}
              cx={cx}
              cy={cy}
              r={4}
              fill={color.ink}
            />
          ))}
      </g>
    ))}
  </>
);
