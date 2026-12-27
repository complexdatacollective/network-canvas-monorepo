import { Bar, color, Control, Node, Panel, Prompt } from './kit.tsx';

const nodes = [
  { x: 70, y: 76, slot: 0 },
  { x: 157, y: 76, slot: 1 },
  { x: 243, y: 76, slot: 2 },
  { x: 330, y: 76, slot: 0 },
  { x: 70, y: 146, slot: 2 },
  { x: 157, y: 146, slot: 0 },
  { x: 243, y: 146, slot: 1 },
];

export const NameGeneratorQuickAdd = () => (
  <>
    <Prompt />
    {nodes.map((node) => (
      <Node key={`${node.x}-${node.y}`} {...node} r={28} />
    ))}
    <Panel x={24} y={192} width={352} height={92} radius={46}>
      <Control x={18} y={18} width={238} height={56} active>
        <Bar x={26} y={21.5} width={136} height={13} />
      </Control>
      {/* While a name is typed, the add button previews the new node. */}
      <Node x={306} y={46} r={36} slot={0} />
      <circle cx={333} cy={19} r={14} fill={color.ink} />
      <path
        d="M333 12V26M326 19H340"
        stroke={color.background}
        strokeWidth={4}
        strokeLinecap="round"
      />
    </Panel>
  </>
);
