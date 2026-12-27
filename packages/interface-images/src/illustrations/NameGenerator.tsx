import { Bar, color, Control, Node, Panel, Prompt, Radio } from './kit.tsx';

const nodes = [
  { x: 60, slot: 0 },
  { x: 130, slot: 1 },
  { x: 200, slot: 2 },
  { x: 270, slot: 0 },
  { x: 340, slot: 1 },
];
const options = [
  { x: 34.5, checked: false },
  { x: 128.5, checked: true },
  { x: 222.5, checked: false },
];

export const NameGenerator = () => (
  <>
    <Prompt />
    {nodes.map((node) => (
      <Node key={node.x} {...node} y={68} r={24} />
    ))}
    <circle cx={360} cy={48} r={12} fill={color.ink} />
    <path
      d="M360 42V54M354 48H366"
      stroke={color.background}
      strokeWidth={3.5}
      strokeLinecap="round"
    />
    <Panel x={36} y={104} width={328} height={184} fill={color.surfaceRaised}>
      <Bar x={24} y={17} width={72} height={8} />
      <Control x={24} y={32} width={280} height={36}>
        <Bar x={18} y={13} width={120} height={10} />
      </Control>
      <Bar x={24} y={82} width={112} height={8} />
      {options.map(({ x, checked }) => (
        <g key={x}>
          <Radio x={x} y={107} r={9} checked={checked} />
          <Bar x={x + 18} y={103} width={46} height={8} />
        </g>
      ))}
      <rect
        x={176}
        y={132}
        width={128}
        height={36}
        rx={18}
        fill={color.primary}
      />
      <Bar x={208} y={145} width={64} height={10} />
    </Panel>
  </>
);
