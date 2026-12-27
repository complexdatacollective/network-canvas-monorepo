import { color, Control, edgeFill, PairCard, Prompt } from './kit.tsx';

const answer = { width: 67, height: 52, radius: 16 };

const strengths = [
  { x: 18, weight: 4, chosen: false },
  { x: 93, weight: 10, chosen: false },
  { x: 168, weight: 18, chosen: true },
];

export const TieStrengthCensus = () => (
  <>
    <Prompt />
    <PairCard tieWidth={18}>
      {strengths.map(({ x, weight, chosen }) => (
        <Control key={x} x={x} y={18} {...answer}>
          {chosen && (
            <rect
              x={2.5}
              y={2.5}
              width={answer.width - 5}
              height={answer.height - 5}
              rx={answer.radius - 2.5}
              fill={color.primaryInk}
              fillOpacity={0.24}
              stroke={color.primaryInk}
              strokeWidth={5}
            />
          )}
          <rect
            x={13.5}
            y={26 - weight / 2}
            width={40}
            height={weight}
            rx={2}
            fill={edgeFill(0)}
          />
        </Control>
      ))}
      <Control x={243} y={18} {...answer}>
        <path
          d="M25.5 18L41.5 34M41.5 18L25.5 34"
          stroke={color.ink}
          strokeWidth={6}
          strokeLinecap="round"
        />
      </Control>
    </PairCard>
  </>
);
