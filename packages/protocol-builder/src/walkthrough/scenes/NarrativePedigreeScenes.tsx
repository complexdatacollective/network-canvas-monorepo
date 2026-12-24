import { Camera, Dna } from 'lucide-react';

import { backOut, segment } from '@codaco/art/illustration/motion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  Chip,
  Click,
  CONTENT,
  defineScene,
  lerp,
  smooth,
  STAGE,
  type Point,
} from './parts.tsx';
import {
  FAMILY,
  FAMILY_MEMBERS,
  FamilyLines,
  PedigreePerson,
  TOOLS,
  ToolsPill,
  ZOOM_TOP,
  ZOOM_Y,
  ZoomControls,
  type FamilyMember,
  type PedigreeShape,
  type PedigreeStatus,
} from './pedigreeParts.tsx';

const TEXT = {
  select: 'Select a condition',
  snapshot: 'Save snapshot',
  key: 'Key',
  atRisk: 'Show possible (at-risk) statuses',
  rows: {
    affected: 'Has this condition',
    obligateAffected: 'Will develop this condition',
    obligateCarrier: 'Carries this condition',
    atRiskAffected: 'May develop this condition',
    atRiskCarrier: 'May carry this condition',
    unknown: 'Not known',
  },
  stages: ['Your family', 'How it runs', 'Later family'],
} as const;

type Condition = Readonly<{
  name: string;
  pattern: string;
  fill: string;
  stroke: string;
  statuses: Partial<Record<FamilyMember, PedigreeStatus>>;
}>;

/** Three conditions, each with the statuses the stage works out. */
const CONDITIONS = {
  cf: {
    name: 'Cystic fibrosis',
    pattern: 'Autosomal recessive',
    fill: 'fill-sea-green',
    stroke: 'stroke-sea-green',
    statuses: {
      sam: 'affected',
      rose: 'obligateCarrier',
      david: 'obligateCarrier',
      you: 'atRiskAffected',
      george: 'atRiskCarrier',
      eleanor: 'atRiskCarrier',
      tom: 'atRiskCarrier',
    },
  },
  hd: {
    name: "Huntington's disease",
    pattern: 'Autosomal dominant',
    fill: 'fill-mustard',
    stroke: 'stroke-mustard',
    statuses: {
      george: 'affected',
      rose: 'atRiskAffected',
      tom: 'atRiskAffected',
      you: 'atRiskAffected',
      sam: 'atRiskAffected',
    },
  },
  ha: {
    name: 'Hemophilia A',
    pattern: 'X-linked recessive',
    fill: 'fill-neon-coral',
    stroke: 'stroke-neon-coral',
    statuses: {
      sam: 'affected',
      rose: 'atRiskCarrier',
      eleanor: 'atRiskCarrier',
      tom: 'atRiskAffected',
    },
  },
} as const satisfies Record<string, Condition>;

type ConditionKey = keyof typeof CONDITIONS;
const CONDITION_ORDER: readonly ConditionKey[] = ['cf', 'hd', 'ha'];

const isAtRisk = (status: PedigreeStatus) =>
  status === 'atRiskAffected' || status === 'atRiskCarrier';

/** A person's status, with possible statuses shown as not known when off. */
const statusOf = (
  condition: Condition,
  member: FamilyMember,
  atRisk: boolean,
): PedigreeStatus => {
  const status = condition.statuses[member] ?? 'unknown';
  return !atRisk && isAtRisk(status) ? 'unknown' : status;
};

/** The family, plain or marked for a condition. */
function Family({
  condition,
  atRisk = false,
  dim = () => false,
  k = () => 1,
}: {
  condition?: Condition;
  atRisk?: boolean;
  dim?: (member: FamilyMember) => boolean;
  k?: (member: FamilyMember) => number;
}) {
  return (
    <>
      <FamilyLines />
      {FAMILY_MEMBERS.map((member) => {
        const person = FAMILY[member];
        return (
          <PedigreePerson
            key={member}
            at={person.at}
            shape={person.shape}
            label={person.label}
            k={k(member)}
            dim={dim(member)}
            {...(condition === undefined
              ? {}
              : {
                  condition: {
                    status: statusOf(condition, member, atRisk),
                    fill: condition.fill,
                    stroke: condition.stroke,
                  },
                })}
          />
        );
      })}
    </>
  );
}

const TOOL_BUTTON = 36;
const SELECT_AT: Point = [TOOLS.x, TOOLS.y - TOOL_BUTTON / 2];
const SNAPSHOT_AT: Point = [TOOLS.x, TOOLS.y + TOOL_BUTTON / 2];

/**
 * The toolbars: the condition menu and Save snapshot along the start edge,
 * the chosen condition's colour on its button, and the zoom controls in the
 * bottom start corner.
 */
function Toolbar({ chosen }: { chosen?: Condition }) {
  return (
    <g>
      <ToolsPill height={TOOL_BUTTON * 2 + 16} />
      <Dna
        x={SELECT_AT[0] - 9}
        y={SELECT_AT[1] - 9}
        width={18}
        height={18}
        strokeWidth={2.4}
        className="text-white"
      />
      {chosen === undefined ? null : (
        <circle
          cx={SELECT_AT[0] + 10}
          cy={SELECT_AT[1] - 10}
          r={5.5}
          className={cx(chosen.fill, 'stroke-cyber-grape')}
          strokeWidth={2}
        />
      )}
      <Camera
        x={SNAPSHOT_AT[0] - 9}
        y={SNAPSHOT_AT[1] - 9}
        width={18}
        height={18}
        strokeWidth={2.4}
        className="text-white"
      />
      <ZoomControls />
    </g>
  );
}

const MENU_HEIGHT = CONDITION_ORDER.length * 30 + 8;
const MENU_TOP = SELECT_AT[1] - MENU_HEIGHT / 2;

/** The condition menu, opening beside its button in the toolbar. */
function ConditionMenu({ k }: { k: number }) {
  if (k <= 0) return null;
  return (
    <g opacity={Math.min(1, k * 2)}>
      <rect
        x={TOOLS.menuX}
        y={MENU_TOP}
        width={190}
        height={MENU_HEIGHT}
        rx={12}
        className="fill-white"
      />
      {CONDITION_ORDER.map((key, i) => {
        const condition = CONDITIONS[key];
        return (
          <g key={key}>
            <circle
              cx={TOOLS.menuX + 18}
              cy={MENU_TOP + 19 + i * 30}
              r={6}
              className={condition.fill}
            />
            <text
              x={TOOLS.menuX + 32}
              y={MENU_TOP + 23.5 + i * 30}
              fontSize={13}
              fontWeight={700}
              className="fill-navy-taupe"
            >
              {condition.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

const menuItemAt = (i: number): Point => [
  TOOLS.menuX + 82,
  MENU_TOP + 19 + i * 30,
];

const KEY = {
  x: CONTENT.right - 12 - 196,
  y: STAGE.y + 12,
  width: 196,
  height: ZOOM_TOP - 10 - (STAGE.y + 12),
} as const;

/** The key: a side panel naming each symbol, shown once a condition is chosen. */
function Key({
  condition,
  atRisk,
  k,
}: {
  condition: Condition;
  atRisk: boolean;
  k: number;
}) {
  if (k <= 0) return null;
  const rows: PedigreeStatus[] = atRisk
    ? [
        'affected',
        'obligateCarrier',
        'atRiskAffected',
        'atRiskCarrier',
        'unknown',
      ]
    : ['affected', 'obligateCarrier', 'unknown'];
  const shape: PedigreeShape = 'square';
  return (
    <g transform={`translate(${(1 - k) * (KEY.width + 22)} 0)`}>
      <rect
        x={KEY.x}
        y={KEY.y}
        width={KEY.width}
        height={KEY.height}
        rx={16}
        className="fill-cyber-grape"
      />
      <text
        x={KEY.x + 14}
        y={KEY.y + 26}
        fontSize={15}
        fontWeight={900}
        className="fill-white"
      >
        {TEXT.key}
      </text>
      {rows.map((status, i) => {
        const y = KEY.y + 54 + i * 42;
        return (
          <g key={status}>
            <g
              transform={`translate(${KEY.x + 26} ${y}) scale(0.55) translate(${-(KEY.x + 26)} ${-y})`}
            >
              <PedigreePerson
                at={[KEY.x + 26, y]}
                shape={shape}
                label=""
                condition={{
                  status,
                  fill: condition.fill,
                  stroke: condition.stroke,
                }}
              />
            </g>
            <text
              x={KEY.x + 46}
              y={y + 4}
              fontSize={10.5}
              fontWeight={700}
              className="fill-white"
            >
              {TEXT.rows[status]}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Shifts the family left, clear of the key. */
const KEY_SHIFT = -75;

/**
 * Shows a narrative pedigree where the participant picks a condition from the
 * toolbar menu, each relative is marked with their status and a key appears,
 * and selecting the participant's own node highlights the relatives the
 * condition could have passed through.
 */
export const NarrativePedigreeIntroScene = defineScene(7.2, ({ t }) => {
  const menu = t >= 0.9 && t < 1.7 ? 1 : 0;
  const chosen = t >= 1.7 ? CONDITIONS.cf : undefined;
  const key = smooth(segment(t, 1.9, 0.5));
  const focused = t >= 4.2;
  const contributors: readonly FamilyMember[] = ['you', 'rose', 'david'];
  const shift = lerp(0, KEY_SHIFT, key);
  return {
    rail: { progress: 0.9 },
    body: (
      <>
        <g transform={`translate(${shift} 0)`}>
          <Family
            {...(chosen === undefined ? {} : { condition: chosen })}
            k={() => (chosen === undefined ? 1 : backOut(segment(t, 1.7, 0.4)))}
            dim={(member) => focused && !contributors.includes(member)}
          />
          {focused ? (
            <path
              d={`M ${FAMILY.you.at[0] - 8} ${FAMILY.you.at[1] - 40} h 16 l -8 10 Z`}
              className="fill-white"
            />
          ) : null}
        </g>
        <Toolbar {...(chosen === undefined ? {} : { chosen })} />
        <ConditionMenu k={menu} />
        <Key condition={CONDITIONS.cf} atRisk={false} k={key} />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: SELECT_AT, at: 0.9 },
          { to: menuItemAt(0), at: 1.7, glide: 0.4 },
          { to: [FAMILY.you.at[0] + KEY_SHIFT, FAMILY.you.at[1]], at: 4.2 },
        ]}
        leave={4.8}
      />
    ),
  };
});

/** A stage card in the protocol timeline. */
function StageCard({
  x,
  title,
  type,
  k = 1,
  faded = false,
}: {
  x: number;
  title: string;
  type: string;
  k?: number;
  faded?: boolean;
}) {
  if (k <= 0) return null;
  const y = CONTENT.y + 110;
  return (
    <g opacity={faded ? 0.4 : Math.min(1, k * 2)}>
      <rect
        x={x}
        y={y}
        width={170}
        height={96}
        rx={14}
        className="fill-cyber-grape"
      />
      <text
        x={x + 14}
        y={y + 30}
        fontSize={11}
        fontWeight={800}
        className="fill-white/60 uppercase"
      >
        {type}
      </text>
      <text
        x={x + 14}
        y={y + 56}
        fontSize={16}
        fontWeight={900}
        className="fill-white"
      >
        {title}
      </text>
    </g>
  );
}

/**
 * Shows a protocol where a narrative pedigree reads the family from an earlier
 * Family Pedigree, and a Family Pedigree that comes later is not offered.
 */
export const NarrativePedigreeSourceScene = defineScene(
  5.2,
  ({ t }) => {
    const cards = [CONTENT.x + 30, CONTENT.x + 262, CONTENT.x + 494];
    const arrow = smooth(segment(t, 1.2, 0.7));
    const from = (cards[0] ?? 0) + 85;
    const to = (cards[1] ?? 0) + 85;
    return {
      body: (
        <>
          <line
            x1={CONTENT.x + 20}
            y1={CONTENT.y + 158}
            x2={CONTENT.right - 20}
            y2={CONTENT.y + 158}
            className="stroke-white/15"
            strokeWidth={3}
          />
          <StageCard
            x={cards[0] ?? 0}
            type="Family Pedigree"
            title={TEXT.stages[0]}
          />
          <StageCard
            x={cards[1] ?? 0}
            type="Narrative Pedigree"
            title={TEXT.stages[1]}
          />
          <StageCard
            x={cards[2] ?? 0}
            type="Family Pedigree"
            title={TEXT.stages[2]}
            faded={t >= 3.0}
          />
          <path
            d={`M ${from} ${CONTENT.y + 104} Q ${(from + to) / 2} ${CONTENT.y + 20} ${to} ${CONTENT.y + 104}`}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - arrow}
            className="stroke-mustard fill-none"
            strokeWidth={4}
            strokeLinecap="round"
            opacity={arrow > 0 ? 1 : 0}
          />
          {arrow >= 1 ? (
            <path
              d={`M ${to - 9} ${CONTENT.y + 92} L ${to} ${CONTENT.y + 106} L ${to + 9} ${CONTENT.y + 92}`}
              className="stroke-mustard fill-none"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          <Chip
            x={(from + to) / 2}
            y={CONTENT.y + 250}
            text="Reads this family"
            size={13}
            k={backOut(segment(t, 1.9, 0.4))}
          />
          <Chip
            x={(cards[2] ?? 0) + 85}
            y={CONTENT.y + 250}
            text="Comes later: not offered"
            size={12}
            fill="fill-white/20"
            ink="fill-white"
            k={backOut(segment(t, 3.0, 0.4))}
          />
        </>
      ),
    };
  },
  { url: 'Protocol' },
);

/**
 * Shows a narrative pedigree where the participant picks three conditions in
 * turn from the toolbar menu, and each pick redraws the family in that
 * condition's color.
 */
export const NarrativePedigreeConditionsScene = defineScene(8.4, ({ t }) => {
  const picks = [
    { at: 1.4, key: 'cf' },
    { at: 3.8, key: 'ha' },
    { at: 6.2, key: 'hd' },
  ] as const;
  const opens = picks.map((p) => p.at - 0.6);
  const menu = picks.some((p, i) => t >= (opens[i] ?? 0) && t < p.at) ? 1 : 0;
  const current = picks.toReversed().find((p) => t >= p.at);
  const chosen = current === undefined ? undefined : CONDITIONS[current.key];
  return {
    rail: { progress: 0.9 },
    body: (
      <>
        <Family {...(chosen === undefined ? {} : { condition: chosen })} />
        <Toolbar {...(chosen === undefined ? {} : { chosen })} />
        <ConditionMenu k={menu} />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={picks.flatMap((p, i) => [
          { to: SELECT_AT, at: opens[i] ?? 0 },
          {
            to: menuItemAt(CONDITION_ORDER.indexOf(p.key)),
            at: p.at,
            glide: 0.4,
          },
        ])}
        leave={6.8}
      />
    ),
  };
});

const SWITCH: Point = [CONTENT.x + 12 + 22, ZOOM_Y];

/**
 * Shows a narrative pedigree where switching on possible statuses adds "may
 * develop" and "may carry" to the certain statuses, and switching them off
 * again shows those relatives as not known.
 */
export const NarrativePedigreeAtRiskScene = defineScene(6.4, ({ t }) => {
  const on = t >= 1.4 && t < 4.6;
  const knob =
    smooth(segment(t, 1.4, 0.25)) * (1 - smooth(segment(t, 4.6, 0.25)));
  return {
    rail: { progress: 0.9 },
    body: (
      <>
        <g transform={`translate(${KEY_SHIFT} 0)`}>
          <Family condition={CONDITIONS.cf} atRisk={on} />
        </g>
        <Key condition={CONDITIONS.cf} atRisk={on} k={1} />
      </>
    ),
    modal: (
      <g>
        <rect
          x={SWITCH[0] - 22}
          y={SWITCH[1] - 18}
          width={286}
          height={36}
          rx={18}
          className="fill-white"
        />
        <rect
          x={SWITCH[0] - 12}
          y={SWITCH[1] - 9}
          width={34}
          height={18}
          rx={9}
          className={knob > 0.5 ? 'fill-sea-green' : 'fill-navy-taupe/25'}
        />
        <circle
          cx={lerp(SWITCH[0] - 3, SWITCH[0] + 13, knob)}
          cy={SWITCH[1]}
          r={7}
          className="fill-white"
        />
        <text
          x={SWITCH[0] + 32}
          y={SWITCH[1] + 4.5}
          fontSize={12}
          fontWeight={800}
          className="fill-navy-taupe"
        >
          {TEXT.atRisk}
        </text>
      </g>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: SWITCH, at: 1.4 },
          { to: SWITCH, at: 4.6, glide: 0.3 },
        ]}
        leave={5.1}
      />
    ),
  };
});
