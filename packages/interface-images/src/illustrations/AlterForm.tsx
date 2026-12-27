import { Bar, color, Control, Node, Panel, Radio } from './kit.tsx';

const person = { x: 68, y: 150 };
const inset = 24;
const cardWidth = 256;
const fieldWidth = cardWidth - inset * 2;

const options = [
  { y: 25, width: 92, checked: false },
  { y: 55, width: 118, checked: true },
  { y: 85, width: 74, checked: false },
];

export const AlterForm = () => (
  <>
    <circle cx={person.x} cy={person.y} r={56} fill={color.surface} />
    {/* The neck that joins the person to the side of the card. */}
    <path
      d="M113.8 117.8A10 10 0 0 0 132 112H136V188H132A10 10 0 0 0 113.8 182.2Z"
      fill={color.surface}
    />
    <Node {...person} r={46} slot={0} />
    <Panel x={132} y={30} width={cardWidth} height={240}>
      <Bar x={inset} y={24} width={84} />
      <Control x={inset} y={39} width={fieldWidth} height={32}>
        <Bar x={16} y={12} width={104} height={8} />
      </Control>
      <Bar x={inset} y={91} width={128} />
      <Control x={inset} y={106} width={fieldWidth} height={110} radius={18}>
        {options.map(({ y, width, checked }) => (
          <g key={y}>
            <Radio x={24} y={y} r={8} checked={checked} />
            <Bar x={44} y={y - 4} width={width} height={8} />
          </g>
        ))}
      </Control>
    </Panel>
  </>
);
