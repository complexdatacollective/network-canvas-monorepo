import { areaFill, Bar, color, FRAME, Node, Panel } from './kit.tsx';

const land = `color-mix(in oklab, ${color.ink} 82%, ${color.background})`;
const water = `color-mix(in oklab, var(--cat-6) 35%, ${color.ink})`;

const sea =
  'M232 -10.5L244 40L258 84L272 126L296 188L322 272L334 310.5H414V-10.5Z';

const roads = 'M76 -25L78 72L96 330M-30 92L78 72L168 150L318.5 175.5';

/** The areas stop short of the roads, so that no road crosses one. */
const chosenArea = 'M90.2 96.5L163.3 159.9L160 208L126 218L97.6 202Z';
const areas = [
  chosenArea,
  'M87.5 24L143 16L137 60L126 99.7L88.4 67.1Z',
  'M143 16L200 28L194 88L204 145.5L172.7 140.1L126 99.7L137 60Z',
  'M163.3 159.9L293.7 182L296 188L306.5 222L236 214L160 208Z',
  'M160 208L236 214L306.5 222L322 272L258 284L184 270Z',
  'M20 93.4L68.3 84.5L76.5 202L36 210L16 152Z',
];

export const Geospatial = () => (
  <>
    <rect {...FRAME} fill={land} />
    <path
      d={roads}
      fill="none"
      stroke={color.ink}
      strokeWidth={12}
      strokeLinejoin="round"
    />
    {/* Drawn over the roads, so that they end at the coast. */}
    <path d={sea} fill={water} />
    <path d={chosenArea} fill={areaFill} fillOpacity={0.5} />
    <path
      d={areas.join('')}
      fill="none"
      stroke={areaFill}
      strokeWidth={4.5}
      strokeLinejoin="round"
    />

    {/* The person being placed, the question, and the answer for a place that is outside every area. */}
    <Panel x={214} y={14} width={172} height={100} radius={20}>
      <Node x={38} y={35} r={23} />
      <Bar x={74} y={21} width={80} height={9} />
      <Bar x={86} y={39} width={56} height={9} />
      <Panel
        x={14}
        y={64}
        width={144}
        height={26}
        radius={13}
        fill={color.surfaceRaised}
      >
        <Bar x={30} y={9} width={84} height={8} />
      </Panel>
    </Panel>

    {/* Zoom in, zoom out, and return to the starting view. */}
    <Panel x={14} y={240} width={132} height={46} radius={23}>
      <g fill="none" stroke={color.ink} strokeWidth={3} strokeLinecap="round">
        <path d="M34 29L40 35M22.5 22H31.5M27 17.5V26.5" />
        <circle cx={27} cy={22} r={9.5} />
        <path d="M73 29L79 35M61.5 22H70.5" />
        <circle cx={66} cy={22} r={9.5} />
        <path d="M105 10.5V14M105 32V35.5M92.5 23H96M114 23H117.5" />
        <circle cx={105} cy={23} r={8.5} />
      </g>
      <circle cx={105} cy={23} r={4} fill={color.ink} />
    </Panel>
  </>
);
