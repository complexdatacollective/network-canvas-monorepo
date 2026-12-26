import { backOut, segment } from '@codaco/art/illustration/motion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { Card, DyadPairs, type DyadPair } from './InterpreterScenes.tsx';
import {
  Chip,
  Click,
  CONTENT,
  defineScene,
  NAMES,
  NEXT_BUTTON,
  PersonNode,
  pressAt,
  Prompt,
  smooth,
  STAGE,
  STAGE_CENTER_X,
  type Point,
} from './parts.tsx';

const TEXT = {
  closeness: 'How close are these two?',
  scale: ['Not close', 'Close', 'Very close'],
  decline: 'No tie',
  values: ['1', '2', '3'],
  declineChip: 'Decline option',
  already: 'Already connected: Close',
  answered: 'Answers',
  edgeList: 'Edge list',
  columns: ['from', 'to', 'type', 'closeness'],
  knows: 'knows',
  noRow: 'No tie: no edge',
  focalQuestion: 'Which of these people does Sam know?',
  focalQuestionAna: 'Which of these people does Ana know?',
  oneToManyColumns: ['from', 'to', 'type'],
  tapped: 'Tapped',
  removeMode: 'Ask about each pair once',
  keepMode: 'Ask about each pair twice',
} as const;

/* ------------------------------------------------- tie-strength census */

const SCALE_CARD = {
  x: STAGE_CENTER_X - 245,
  y: STAGE.y + 164,
  width: 490,
  height: 100,
} as const;
const OPTION = { width: 108, height: 36, gap: 10 } as const;
const OPTIONS_X = STAGE_CENTER_X - (4 * OPTION.width + 3 * OPTION.gap) / 2;
const OPTIONS_Y = SCALE_CARD.y + 52;

/** Where the participant clicks to choose option `i`; 3 is the decline. */
const optionAt = (i: number): Point => [
  OPTIONS_X + i * (OPTION.width + OPTION.gap) + OPTION.width / 2,
  OPTIONS_Y + OPTION.height / 2,
];

/**
 * The scale's options as the interview draws them: a horizontal row of
 * bordered cards with a radio dot, in the attribute's order, the decline
 * option last. The chosen card's border and dot take the primary color.
 */
function ScaleOptions({
  chosen,
  reveal = () => 1,
}: {
  chosen: number | undefined;
  reveal?: (i: number) => number;
}) {
  const labels = [...TEXT.scale, TEXT.decline];
  return (
    <>
      {labels.map((label, i) => {
        const k = reveal(i);
        if (k <= 0) return null;
        const left = OPTIONS_X + i * (OPTION.width + OPTION.gap);
        const picked = chosen === i;
        const dot: Point = [left + 22, OPTIONS_Y + OPTION.height / 2];
        return (
          <g
            key={label}
            opacity={Math.min(1, k)}
            transform={`translate(0 ${(1 - Math.min(1, k)) * 14})`}
          >
            <rect
              x={left}
              y={OPTIONS_Y}
              width={OPTION.width}
              height={OPTION.height}
              rx={8}
              className={cx(
                'fill-navy-taupe',
                picked ? 'stroke-sea-green' : 'stroke-white/20',
              )}
              strokeWidth={3}
            />
            <circle
              cx={dot[0]}
              cy={dot[1]}
              r={9}
              className="fill-none stroke-white/40"
              strokeWidth={2}
            />
            {picked ? (
              <circle
                cx={dot[0]}
                cy={dot[1]}
                r={6}
                className="fill-sea-green"
              />
            ) : null}
            <text
              x={left + 38}
              y={OPTIONS_Y + 26}
              fontSize={15}
              fontWeight={700}
              className="fill-white"
            >
              {label}
            </text>
          </g>
        );
      })}
    </>
  );
}

function ScaleCard({
  chosen,
  reveal,
}: {
  chosen: number | undefined;
  reveal?: (i: number) => number;
}) {
  return (
    <>
      <Card
        x={SCALE_CARD.x}
        y={SCALE_CARD.y}
        width={SCALE_CARD.width}
        height={SCALE_CARD.height}
      />
      <text
        x={STAGE_CENTER_X}
        y={SCALE_CARD.y + 34}
        textAnchor="middle"
        fontSize={18}
        fontWeight={600}
        className="fill-white"
      >
        {TEXT.closeness}
      </text>
      <ScaleOptions chosen={chosen} reveal={reveal} />
    </>
  );
}

type Rated = Readonly<{
  pair: DyadPair;
  /** The option chosen, 3 for the decline. */
  option?: number;
  /** The option already chosen when the pair arrives. */
  preset?: number;
}>;

const DECLINE = 3;

const toPair = ({ pair, option }: Rated): DyadPair =>
  option === undefined
    ? pair
    : { ...pair, answer: option === DECLINE ? 'no' : 'yes' };

function chosenOption(t: number, rated: readonly Rated[]) {
  const current = rated.findLast((r) => t >= r.pair.enter);
  if (current === undefined) return undefined;
  const { answerAt } = current.pair;
  if (answerAt !== undefined && t >= answerAt) return current.option;
  return current.preset;
}

/**
 * Shows a tie-strength census where the participant chooses an option on the
 * scale for the first pair and an edge fills in, chooses No tie for the next
 * pair and no edge appears, and then a third pair arrives.
 */
export const TieStrengthIntroScene = defineScene(6.0, ({ t }) => {
  const rated: readonly Rated[] = [
    {
      pair: {
        from: NAMES.sam,
        to: NAMES.ana,
        enter: 0,
        leave: 1.9,
        answerAt: 1.2,
      },
      option: 1,
    },
    {
      pair: {
        from: NAMES.sam,
        to: NAMES.jo,
        enter: 2.0,
        leave: 4.1,
        answerAt: 3.5,
      },
      option: DECLINE,
    },
    { pair: { from: NAMES.ana, to: NAMES.jo, enter: 4.2, leave: 99 } },
  ];
  return {
    rail: { progress: t < 2 ? 0.7 : t < 4.2 ? 0.72 : 0.74 },
    body: (
      <>
        <DyadPairs t={t} pairs={rated.map(toPair)} />
        <ScaleCard chosen={chosenOption(t, rated)} />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: optionAt(1), at: 1.2 },
          { to: optionAt(DECLINE), at: 3.5 },
        ]}
        leave={4.0}
      />
    ),
  };
});

/* ------------------------------------------- one to many dyad census */

const FOCAL: Point = [STAGE_CENTER_X, STAGE.y + 132];
const LIST = {
  x: STAGE_CENTER_X - 170,
  y: STAGE.y + 190,
  width: 340,
  height: 100,
} as const;
const TARGET_R = 28;

/** Where target `i` of `count` sits in the list below the focal node. */
const targetAt = (i: number, count: number): Point => [
  STAGE_CENTER_X + (i - (count - 1) / 2) * 92,
  LIST.y + LIST.height / 2,
];

/** A node in the target list, with the white ring of a selected one. */
function Target({
  at,
  label,
  selected,
  k = 1,
}: {
  at: Point;
  label: string;
  /** 0 to 1, the ring arriving. */
  selected: number;
  k?: number;
}) {
  if (k <= 0) return null;
  return (
    <g opacity={Math.min(1, k)}>
      {selected > 0 ? (
        <circle
          cx={at[0]}
          cy={at[1]}
          r={TARGET_R + 5 * backOut(selected)}
          className="fill-white"
        />
      ) : null}
      <PersonNode x={at[0]} y={at[1]} r={TARGET_R} label={label} k={1} />
    </g>
  );
}

function TargetPanel() {
  return (
    <rect
      x={LIST.x}
      y={LIST.y}
      width={LIST.width}
      height={LIST.height}
      rx={20}
      className="fill-cyber-grape"
    />
  );
}

/**
 * Shows a one to many dyad census where the participant taps the alters the
 * question applies to and presses Next, and the next focal node appears with a
 * shorter list that leaves out the previous focal node.
 */
export const OneToManyIntroScene = defineScene(6.4, ({ t }) => {
  const turn = smooth(segment(t, 3.6, 0.6));
  const first = [NAMES.ana, NAMES.jo, NAMES.kai, NAMES.lin];
  const second = [NAMES.jo, NAMES.kai, NAMES.lin];
  const taps: Record<string, number> = { [NAMES.ana]: 1.0, [NAMES.kai]: 1.8 };
  const secondTaps: Record<string, number> = { [NAMES.jo]: 5.0 };
  return {
    rail: { progress: t < 3.6 ? 0.6 : 0.62, press: pressAt(t, [3.3]) },
    body: (
      <>
        <g opacity={1 - turn}>
          <Prompt text={TEXT.focalQuestion} y={STAGE.y + 50} size={22} />
          <PersonNode
            x={FOCAL[0]}
            y={FOCAL[1]}
            label={NAMES.sam}
            k={1}
            r={42}
          />
        </g>
        <g opacity={turn}>
          <Prompt text={TEXT.focalQuestionAna} y={STAGE.y + 50} size={22} />
          <PersonNode
            x={FOCAL[0]}
            y={FOCAL[1]}
            label={NAMES.ana}
            k={1}
            r={42}
          />
        </g>
        <TargetPanel />
        {(turn < 0.5 ? first : second).map((label, i, list) => {
          const at = targetAt(i, list.length);
          const tapAt = (turn < 0.5 ? taps : secondTaps)[label];
          const ring = tapAt === undefined ? 0 : smooth(segment(t, tapAt, 0.3));
          return (
            <Target
              key={label}
              at={at}
              label={label}
              selected={ring}
              k={turn < 0.5 ? 1 - turn * 2 : turn * 2 - 1}
            />
          );
        })}
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: targetAt(0, 4), at: 1.0 },
          { to: targetAt(2, 4), at: 1.8 },
          { to: NEXT_BUTTON, at: 3.3 },
          { to: targetAt(0, 3), at: 5.0 },
        ]}
        leave={5.6}
      />
    ),
  };
});

/**
 * Shows the two repeated pairs settings of a one to many dyad census side by
 * side over three turns: with Ask about each pair once, each turn's list is
 * shorter, and with Ask about each pair twice, every other alter is listed on
 * every turn.
 */
export const OneToManyRemoveScene = defineScene(
  6.0,
  ({ t }) => {
    const names = [NAMES.sam, NAMES.ana, NAMES.jo, NAMES.kai];
    const width = (CONTENT.right - CONTENT.x) / 2;
    const columns = [
      { x: CONTENT.x + width / 2, label: TEXT.removeMode, remove: true },
      { x: CONTENT.x + width * 1.5, label: TEXT.keepMode, remove: false },
    ];
    const turnLength = 1.6;
    const turn = Math.min(2, Math.floor(Math.max(0, t - 0.6) / turnLength));
    const within = segment(t - 0.6 - turn * turnLength, 0, 0.4);
    return {
      body: (
        <>
          <line
            x1={CONTENT.x + width}
            y1={CONTENT.y}
            x2={CONTENT.x + width}
            y2={CONTENT.bottom}
            className="stroke-white/15"
            strokeWidth={2}
          />
          {columns.map((c) => {
            const focal = names[turn] ?? NAMES.sam;
            const others = names.filter(
              (n, i) => n !== focal && (!c.remove || i > turn),
            );
            const listWidth = 280;
            const listY = CONTENT.y + 200;
            return (
              <g key={c.label}>
                <Chip x={c.x} y={CONTENT.y + 30} text={c.label} size={14} />
                <g opacity={smooth(within)}>
                  <PersonNode
                    x={c.x}
                    y={CONTENT.y + 110}
                    label={focal}
                    k={1}
                    r={34}
                  />
                  <rect
                    x={c.x - listWidth / 2}
                    y={listY}
                    width={listWidth}
                    height={110}
                    rx={18}
                    className="fill-cyber-grape"
                  />
                  {others.map((n, i) => (
                    <PersonNode
                      key={n}
                      x={c.x + (i - (others.length - 1) / 2) * 70}
                      y={listY + 55}
                      label={n}
                      k={1}
                      r={24}
                    />
                  ))}
                </g>
              </g>
            );
          })}
        </>
      ),
    };
  },
  { url: 'Turns' },
);
