import { Bar, color, Control, Panel } from './kit.tsx';

const card = { x: 56, width: 288 };
const inset = 24;
const field = { x: inset, width: card.width - inset * 2, height: 32 };

export const EgoForm = () => (
  <Panel {...card} y={14} height={272} radius={20}>
    <Bar x={inset} y={24} width={112} height={14} />
    <Bar x={inset} y={52} width={196} height={8} />
    <Bar x={inset} y={84} width={92} height={8} />
    <Control {...field} y={98} active>
      <Bar x={16} y={12} width={84} height={8} />
    </Control>
    <Bar x={inset} y={148} width={66} height={8} />
    <Control {...field} y={162}>
      <Bar x={54} y={12} width={30} height={8} />
      <path
        d={`M40 3V29M${field.width - 40} 3V29`}
        stroke={color.ink}
        strokeOpacity={0.28}
        strokeWidth={3}
      />
      <path
        d={`M16 16H28M${field.width - 28} 16H${field.width - 16}M${field.width - 22} 10V22`}
        stroke={color.ink}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
    </Control>
    <Bar x={inset} y={212} width={118} height={8} />
    <rect
      x={inset}
      y={226}
      width={42}
      height={22}
      rx={11}
      fill={color.primary}
    />
    <circle cx={inset + 31} cy={237} r={7.5} fill={color.ink} />
  </Panel>
);
