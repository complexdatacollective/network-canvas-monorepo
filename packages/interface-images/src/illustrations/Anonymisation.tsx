import { Bar, color, Control, Panel } from './kit.tsx';

const inset = 18;

const fields = [
  { y: 16, label: 72, characters: 8, active: false },
  { y: 75, label: 106, characters: 5, active: true },
];

export const Anonymisation = () => (
  <Panel x={56} y={14} width={288} height={272} radius={20}>
    <Bar x={24} y={24} width={126} height={14} />
    <Bar x={24} y={50} width={172} height={8} />
    <Bar x={24} y={66} width={132} height={8} />

    {/* The interview shows no padlock: it tells this card apart from a form. */}
    <g opacity={0.45}>
      <path
        d="M230 44V34A12 12 0 0 1 254 34V44"
        fill="none"
        stroke={color.ink}
        strokeWidth={6}
      />
      <rect x={221} y={42} width={42} height={33} rx={7} fill={color.ink} />
      <circle cx={242} cy={58.5} r={5} fill={color.surface} />
    </g>

    <Panel x={18} y={90} width={252} height={164} fill="var(--surface-1)">
      {fields.map(({ y, label, characters, active }) => (
        <g key={y}>
          <Bar x={inset} y={y} width={label} height={8} />
          <Control x={inset} y={y + 13} width={216} height={32} active={active}>
            {Array.from({ length: characters }, (_, index) => (
              <circle
                key={index}
                cx={21 + index * 15}
                cy={16}
                r={5}
                fill={color.ink}
              />
            ))}
          </Control>
        </g>
      ))}
      <rect
        x={inset}
        y={130}
        width={78}
        height={24}
        rx={12}
        fill={color.primary}
      />
      <Bar x={inset + 18} y={138} width={42} height={8} />
    </Panel>
  </Panel>
);
