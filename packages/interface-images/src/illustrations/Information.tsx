import { Bar, color, Panel } from './kit.tsx';

const inset = 24;
const picture = { width: 240, height: 135 };
const lines = [
  { y: 207, width: 240 },
  { y: 224, width: 240 },
  { y: 241, width: 142 },
];

/** A solid tint, so that shapes which overlap do not show through each other. */
const tint = (strength: number) =>
  `color-mix(in oklab, ${color.ink} ${strength}%, ${color.surface})`;

export const Information = () => (
  <Panel x={56} y={14} width={288} height={272} radius={20}>
    <Bar x={inset} y={24} width={128} height={14} />
    <g transform={`translate(${inset} 54)`}>
      <rect {...picture} fill={tint(14)} />
      <circle cx={190} cy={38} r={17} fill={tint(62)} />
      <path d="M0 122L66 47Q74 38 82 47L130 100L72 135H0Z" fill={tint(30)} />
      <path d="M72 135L146 73Q156 65 166 73L240 135Z" fill={tint(46)} />
    </g>
    {lines.map(({ y, width }) => (
      <Bar key={y} x={inset} y={y} width={width} height={8} />
    ))}
  </Panel>
);
