import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Pencil,
  RotateCcw,
  Snowflake,
} from 'lucide-react';

import { segment } from '@codaco/art/illustration/motion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  Click,
  defineScene,
  NAMES,
  smooth,
  STAGE,
  type Point,
} from './parts.tsx';
import {
  CANVAS,
  CanvasNode,
  Circles,
  Edge,
  NODE_R,
} from './SociogramScenes.tsx';

const TEXT = {
  presets: ['Friends', 'Groups', 'Support'],
} as const;

/** One network, laid out as a participant left it on a sociogram. */
const PEOPLE: readonly { label: string; at: Point }[] = [
  { label: NAMES.sam, at: [CANVAS.x - 95, CANVAS.y - 60] },
  { label: NAMES.ana, at: [CANVAS.x - 30, CANVAS.y - 105] },
  { label: NAMES.jo, at: [CANVAS.x - 70, CANVAS.y + 30] },
  { label: NAMES.kai, at: [CANVAS.x + 85, CANVAS.y + 20] },
  { label: NAMES.lin, at: [CANVAS.x + 60, CANVAS.y + 95] },
];

const at = (label: string): Point =>
  PEOPLE.find((p) => p.label === label)?.at ?? [CANVAS.x, CANVAS.y];

const EDGES: readonly [string, string][] = [
  [NAMES.sam, NAMES.ana],
  [NAMES.sam, NAMES.jo],
  [NAMES.kai, NAMES.lin],
  [NAMES.jo, NAMES.kai],
];

/** The groups a categorical attribute draws, Jo in both. */
const GROUPS: readonly { members: readonly string[]; color: number }[] = [
  { members: [NAMES.sam, NAMES.ana, NAMES.jo], color: 1 },
  { members: [NAMES.jo, NAMES.kai, NAMES.lin], color: 2 },
];

const HULL_FILLS = ['fill-cat-1', 'fill-cat-2'] as const;
const HULL_STROKES = ['stroke-cat-1', 'stroke-cat-2'] as const;

/**
 * A group as the interview draws it: the shape around its members, filled
 * and stroked wide and round in the category's color, half transparent.
 */
export function Hull({
  points,
  color,
  k,
}: {
  points: readonly Point[];
  color: number;
  k: number;
}) {
  if (k <= 0 || points.length === 0) return null;
  const cx0 = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cy0 = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const d = `M ${points.map((p) => `${p[0]} ${p[1]}`).join(' L ')} Z`;
  return (
    <path
      d={d}
      transform={`translate(${cx0} ${cy0}) scale(${Math.max(0.001, k)}) translate(${-cx0} ${-cy0})`}
      className={cx(HULL_FILLS[color - 1], HULL_STROKES[color - 1])}
      strokeWidth={NODE_R * 2 + 24}
      strokeLinejoin="round"
      strokeLinecap="round"
      opacity={0.45}
    />
  );
}

function Network({
  edges = 0,
  hulls = 0,
  highlighted = () => 0,
}: {
  /** 0 to 1, the edges showing. */
  edges?: number;
  /** 0 to 1, the groups showing. */
  hulls?: number;
  /** 0 to 1 for each node's highlight ring. */
  highlighted?: (label: string) => number;
}) {
  return (
    <>
      <Circles n={4} />
      {GROUPS.map((g) => (
        <Hull
          key={g.color}
          points={g.members.map(at)}
          color={g.color}
          k={hulls}
        />
      ))}
      <g opacity={edges}>
        {EDGES.map(([a, b]) => (
          <Edge key={`${a}-${b}`} from={at(a)} to={at(b)} />
        ))}
      </g>
      {PEOPLE.map((p) => (
        <CanvasNode
          key={p.label}
          at={p.at}
          label={p.label}
          ring={highlighted(p.label)}
        />
      ))}
    </>
  );
}

/** The preset card, in the top start corner below Display options. */
const SWITCHER = {
  width: 214,
  height: 50,
  x: STAGE.x + 12,
  y: STAGE.y + 44,
} as const;
const SWITCHER_MID = SWITCHER.y + SWITCHER.height / 2;
const PREVIOUS_PRESET: Point = [SWITCHER.x + 24, SWITCHER_MID];
const NEXT_PRESET: Point = [SWITCHER.x + 150, SWITCHER_MID];
const COLLAPSE: Point = [SWITCHER.x + SWITCHER.width - 25, SWITCHER_MID];

/**
 * The preset card: previous, the preset's label and next, and the button
 * that folds the card away.
 */
function PresetSwitcher({
  label,
  first,
  last,
}: {
  label: string;
  first: boolean;
  last: boolean;
}) {
  return (
    <g>
      <rect
        x={SWITCHER.x}
        y={SWITCHER.y}
        width={SWITCHER.width}
        height={SWITCHER.height}
        rx={16}
        className="fill-cyber-grape"
      />
      <circle
        cx={PREVIOUS_PRESET[0]}
        cy={SWITCHER_MID}
        r={13}
        className="fill-white/10"
      />
      {/* oxlint-disable-next-line direction/inline-arrow-turns -- the scene is drawn at fixed coordinates and does not mirror, so this marks the previous preset on the physical left */}
      <ChevronLeft
        x={PREVIOUS_PRESET[0] - 9}
        y={SWITCHER_MID - 9}
        width={18}
        height={18}
        strokeWidth={3}
        className={first ? 'text-white/30' : 'text-white'}
      />
      <text
        x={(PREVIOUS_PRESET[0] + NEXT_PRESET[0]) / 2}
        y={SWITCHER_MID + 6}
        textAnchor="middle"
        fontSize={16}
        fontWeight={800}
        className="fill-white"
      >
        {label}
      </text>
      <circle
        cx={NEXT_PRESET[0]}
        cy={SWITCHER_MID}
        r={13}
        className="fill-white/10"
      />
      {/* oxlint-disable-next-line direction/inline-arrow-turns -- the scene is drawn at fixed coordinates and does not mirror, so this marks the next preset on the physical right */}
      <ChevronRight
        x={NEXT_PRESET[0] - 9}
        y={SWITCHER_MID - 9}
        width={18}
        height={18}
        strokeWidth={3}
        className={last ? 'text-white/30' : 'text-white'}
      />
      <line
        x1={NEXT_PRESET[0] + 21}
        y1={SWITCHER.y + 10}
        x2={NEXT_PRESET[0] + 21}
        y2={SWITCHER.y + SWITCHER.height - 10}
        className="stroke-white/20"
        strokeWidth={2}
      />
      <circle
        cx={COLLAPSE[0]}
        cy={COLLAPSE[1]}
        r={13}
        className="fill-white/10"
      />
      <Minus
        x={COLLAPSE[0] - 8}
        y={COLLAPSE[1] - 8}
        width={16}
        height={16}
        strokeWidth={3}
        className="text-white"
      />
    </g>
  );
}

/**
 * Shows a narrative where the participant steps through three presets with the
 * next arrow, from one that draws edges, to one that groups nodes, to one that
 * highlights two nodes.
 */
export const NarrativeIntroScene = defineScene(6.2, ({ t }) => {
  const toGroups = smooth(segment(t, 2.0, 0.5));
  const toSupport = smooth(segment(t, 4.2, 0.5));
  const preset = t < 2.0 ? 0 : t < 4.2 ? 1 : 2;
  return {
    rail: { progress: 0.85 },
    body: (
      <>
        <Network
          edges={1 - toGroups}
          hulls={toGroups * (1 - toSupport)}
          highlighted={(label) =>
            label === NAMES.ana || label === NAMES.kai ? toSupport : 0
          }
        />
        <PresetSwitcher
          label={TEXT.presets[preset] ?? ''}
          first={preset === 0}
          last={preset === 2}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: NEXT_PRESET, at: 2.0 },
          { to: NEXT_PRESET, at: 4.2 },
        ]}
        leave={4.8}
      />
    ),
  };
});

const TOOLBAR = { x: STAGE.x + 12, y: STAGE.bottom - 65, height: 46 } as const;
const toolAt = (i: number): Point => [
  TOOLBAR.x + 28 + i * 46,
  TOOLBAR.y + TOOLBAR.height / 2,
];

/**
 * Shows a narrative where the participant turns on the pencil and draws a line
 * around a group that fades away, then turns on the snowflake and draws an
 * arrow that stays until the reset button clears it.
 */
export const NarrativeDrawScene = defineScene(6.4, ({ t }) => {
  const pencilOn = t >= 0.6;
  const frozen = t >= 3.4;
  const first = smooth(segment(t, 1.2, 0.9));
  const firstFade = 1 - smooth(segment(t, 2.2, 1.0));
  const second = smooth(segment(t, 4.0, 0.9));
  const secondFade = 1 - smooth(segment(t, 5.6, 0.3));
  const loop = `M ${CANVAS.x - 150} ${CANVAS.y - 40} C ${CANVAS.x - 150} ${CANVAS.y - 170} ${CANVAS.x + 20} ${CANVAS.y - 170} ${CANVAS.x + 10} ${CANVAS.y - 50} S ${CANVAS.x - 150} ${CANVAS.y + 90} ${CANVAS.x - 150} ${CANVAS.y - 40}`;
  const arrow = `M ${CANVAS.x + 160} ${CANVAS.y + 150} Q ${CANVAS.x + 150} ${CANVAS.y + 60} ${CANVAS.x + 110} ${CANVAS.y + 40}`;
  const tools = [
    { icon: Pencil, on: pencilOn },
    { icon: Snowflake, on: frozen },
    { icon: RotateCcw, on: false },
  ];
  return {
    rail: { progress: 0.85 },
    body: (
      <>
        <Network edges={1} />
        <path
          d={loop}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - first}
          className="fill-none stroke-white"
          strokeWidth={3}
          strokeLinecap="round"
          opacity={first > 0 ? firstFade : 0}
        />
        <path
          d={arrow}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - second}
          className="fill-none stroke-white"
          strokeWidth={3}
          strokeLinecap="round"
          opacity={second > 0 ? secondFade : 0}
        />
        <rect
          x={TOOLBAR.x}
          y={TOOLBAR.y}
          width={46 * 3 + 10}
          height={TOOLBAR.height}
          rx={TOOLBAR.height / 2}
          className="fill-cyber-grape"
        />
        {tools.map(({ icon: Glyph, on }, i) => {
          const [x, y] = toolAt(i);
          return (
            <g key={i}>
              {on ? (
                <circle cx={x} cy={y} r={18} className="fill-white/20" />
              ) : null}
              <Glyph
                x={x - 11}
                y={y - 11}
                width={22}
                height={22}
                strokeWidth={2.4}
                className="text-white"
              />
            </g>
          );
        })}
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: toolAt(0), at: 0.6 },
          { to: [CANVAS.x - 150, CANVAS.y - 40], at: 1.15, ring: false },
          {
            to: [CANVAS.x + 10, CANVAS.y - 50],
            at: 2.1,
            glide: 0.9,
            ring: false,
          },
          { to: toolAt(1), at: 3.4 },
          { to: [CANVAS.x + 160, CANVAS.y + 150], at: 3.95, ring: false },
          {
            to: [CANVAS.x + 110, CANVAS.y + 40],
            at: 4.9,
            glide: 0.9,
            ring: false,
          },
          { to: toolAt(2), at: 5.6 },
        ]}
        leave={6.0}
      />
    ),
  };
});
