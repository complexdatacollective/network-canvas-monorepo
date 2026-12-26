import { Bar, color, Control, PairCard, Prompt } from './kit.tsx';

const answer = { width: 140, height: 52, radius: 16 };

const answers = [
  { x: 18, glyph: 'M-8 .5L-2.5 6L8.5 -6', chosen: true },
  { x: 170, glyph: 'M-6 -6L6 6M6 -6L-6 6', chosen: false },
];

export const DyadCensus = () => (
  <>
    <Prompt />
    <PairCard tieWidth={9}>
      {answers.map(({ x, glyph, chosen }) => (
        <Control key={x} x={x} y={18} {...answer} active={chosen}>
          {chosen && (
            <rect
              width={answer.width}
              height={answer.height}
              rx={answer.radius}
              fill={color.primary}
            />
          )}
          <g transform="translate(32 26)">
            <circle
              r={16}
              fill={color.ink}
              fillOpacity={chosen ? 0.24 : 0.14}
            />
            <path
              d={glyph}
              fill="none"
              stroke={color.ink}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <Bar x={60} y={21.5} width={52} height={9} />
        </Control>
      ))}
    </PairCard>
  </>
);
