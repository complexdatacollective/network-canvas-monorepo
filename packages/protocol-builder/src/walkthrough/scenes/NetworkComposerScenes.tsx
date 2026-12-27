import {
  Link,
  MousePointer2,
  Plus,
  Redo2,
  Shapes,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { backOut, segment } from '@codaco/art/illustration/motion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { Hull } from './NarrativeScenes.tsx';
import {
  CalloutPin,
  Chip,
  Click,
  CONTENT,
  defineScene,
  lerp,
  midpoint,
  NAMES,
  NAVIGATION_TOP,
  settle,
  smooth,
  STAGE,
  STAGE_CENTER_X,
  typed,
  type Point,
} from './parts.tsx';
import { CANVAS, CanvasNode, Circles, Edge } from './SociogramScenes.tsx';

const TEXT = {
  placeholder: 'Type a name, then press Enter',
  quickAdd: 'Quick add attribute: name',
  layout: 'Layout: position',
  edgeTypes: ['Friends', 'Advice'],
  addButtons: ['Add a friend', 'Add a place'],
  groups: ['Family', 'Work'],
  tools: [
    'Select and move',
    'Add node',
    'Draw edge',
    'Groups',
    'Automatic layout',
    'Undo',
    'Redo',
  ],
  closeness: 'How close are you?',
  nickname: 'Nickname',
  nicknameValue: 'Sammy',
  talk: 'How often do you talk?',
  talkOptions: ['Daily', 'Weekly', 'Monthly'],
  remove: 'Delete',
  savedAsYouGo: 'Saved as you go',
} as const;

/** The width and height of the canvas beside the navigation rail. */
const WIDTH = STAGE.right - STAGE.x;
const HEIGHT = STAGE.bottom - STAGE.y;

/** A position as the layout stores it: 0 to 1 across the canvas. */
const normalised = ([x, y]: Point) =>
  [
    ((x - STAGE.x) / WIDTH).toFixed(2),
    ((y - STAGE.y) / HEIGHT).toFixed(2),
  ] as const;

/** One network, as the interviewer might leave it. */
const PEOPLE: readonly { label: string; at: Point }[] = [
  { label: NAMES.sam, at: [CANVAS.x - 110, CANVAS.y - 50] },
  { label: NAMES.ana, at: [CANVAS.x - 20, CANVAS.y - 110] },
  { label: NAMES.jo, at: [CANVAS.x - 10, CANVAS.y + 40] },
  { label: NAMES.kai, at: [CANVAS.x + 110, CANVAS.y - 10] },
  { label: NAMES.lin, at: [CANVAS.x + 90, CANVAS.y + 110] },
];

const at = (label: string, dx = 0): Point => {
  const point = PEOPLE.find((p) => p.label === label)?.at ?? [
    CANVAS.x,
    CANVAS.y,
  ];
  return [point[0] + dx, point[1]];
};

/** Network positions shifted left, clear of the inspector. */
const SHIFT = -80;

/** The palette of a stage with one node type. */
const TOOLS = [
  { key: 'select', icon: MousePointer2 },
  { key: 'add', icon: Plus },
  { key: 'edge', icon: Link },
  { key: 'groups', icon: Shapes },
  { key: 'layout', icon: Sparkles },
  { key: 'undo', icon: Undo2 },
  { key: 'redo', icon: Redo2 },
] as const;

/**
 * The palette of a stage with two node types: an add button for each, and no
 * groups, which need a stage with one node type. As in the interview, each add
 * button is drawn as a node of its type, in that type's color and shape, with
 * a + over it, so the two buttons can be told apart.
 */
const TWO_TYPE_TOOLS = [
  { key: 'select', icon: MousePointer2 },
  {
    key: 'add',
    icon: Plus,
    node: { shape: 'circle', fill: 'fill-neon-coral' },
  },
  {
    key: 'addPlace',
    icon: Plus,
    node: { shape: 'square', fill: 'fill-slate-blue' },
  },
  { key: 'edge', icon: Link },
  { key: 'layout', icon: Sparkles },
  { key: 'undo', icon: Undo2 },
  { key: 'redo', icon: Redo2 },
] as const;

type Tools = typeof TOOLS | typeof TWO_TYPE_TOOLS;
type Tool = Tools[number]['key'];

const TOOL_GAP = 36;
const GROUP_GAP = 14;
/** How many tools sit above the separator, which is the same in both palettes. */
const FIRST_GROUP = 4;
/** The palette runs down the start edge, below Exit and Display options. */
const PALETTE = {
  x: STAGE.x + 12,
  width: 46,
  top: STAGE.y + 44,
  height: TOOLS.length * TOOL_GAP + GROUP_GAP + 12,
} as const;
const PALETTE_RIGHT = PALETTE.x + PALETTE.width;

/**
 * The spot the interview gives the `i`th node added with automatic layout
 * off: a grid read from the top left, kept clear of the palette.
 */
const gridCell = (i: number): Point => [
  PALETTE_RIGHT + 48 + (i % 7) * 64,
  STAGE.y + HEIGHT * (0.12 + Math.floor(i / 7) * 0.18),
];

/** The middle of a tool's button on the palette. */
const toolAt = (tool: Tool, tools: Tools = TOOLS): Point => {
  const i = tools.findIndex((entry) => entry.key === tool);
  return [
    PALETTE.x + PALETTE.width / 2,
    PALETTE.top +
      6 +
      TOOL_GAP / 2 +
      i * TOOL_GAP +
      (i >= FIRST_GROUP ? GROUP_GAP : 0),
  ];
};

/**
 * The floating tool palette down the left of the canvas: select, an add
 * button for each node type, draw edge and groups, then automatic layout and
 * undo and redo. The tool in use
 * is filled, in its edge type's or group's color while it has one.
 */
function Palette({
  tools = TOOLS,
  active = [],
  tint,
  dimmed = [],
  pressed,
}: {
  /** The tools of a stage with one node type, or of one with two. */
  tools?: Tools;
  active?: readonly Tool[];
  /** The fill of an active edge or groups tool. */
  tint?: string;
  /** Tools greyed out, as undo and redo are with nothing to undo or redo. */
  dimmed?: readonly Tool[];
  /** A tool being pressed: its fill grows in as `k` runs from 0 to 1. */
  pressed?: Readonly<{ tool: Tool; k: number }>;
}) {
  const separator = PALETTE.top + 6 + TOOL_GAP * FIRST_GROUP + GROUP_GAP / 2;
  return (
    <g>
      <rect
        x={PALETTE.x}
        y={PALETTE.top}
        width={PALETTE.width}
        height={PALETTE.height}
        rx={PALETTE.width / 2}
        className="fill-white/10 stroke-white/20"
        strokeWidth={2}
      />
      <line
        x1={PALETTE.x + 12}
        y1={separator}
        x2={PALETTE_RIGHT - 12}
        y2={separator}
        className="stroke-white/20"
        strokeWidth={2}
      />
      {tools.map((tool) => {
        const { key, icon: Glyph } = tool;
        const node = 'node' in tool ? tool.node : undefined;
        const [x, y] = toolAt(key, tools);
        const grow = pressed?.tool === key ? backOut(pressed.k) : 1;
        const on = active.includes(key) && grow > 0;
        const colored =
          on && tint !== undefined && (key === 'edge' || key === 'groups');
        return (
          <g key={key}>
            {on ? (
              <circle
                cx={x}
                cy={y}
                r={18 * grow}
                className={colored ? tint : 'fill-white'}
              />
            ) : null}
            {node === undefined ? (
              <Glyph
                x={x - 11}
                y={y - 11}
                width={22}
                height={22}
                strokeWidth={2.4}
                className={on && !colored ? 'text-navy-taupe' : 'text-white'}
                opacity={dimmed.includes(key) ? 0.35 : 1}
              />
            ) : (
              <>
                {node.shape === 'circle' ? (
                  <circle
                    cx={x}
                    cy={y}
                    r={13}
                    className={cx(node.fill, 'stroke-white/90')}
                    strokeWidth={2}
                  />
                ) : (
                  <rect
                    x={x - 12}
                    y={y - 12}
                    width={24}
                    height={24}
                    rx={4}
                    className={cx(node.fill, 'stroke-white/90')}
                    strokeWidth={2}
                  />
                )}
                <Glyph
                  x={x - 8}
                  y={y - 8}
                  width={16}
                  height={16}
                  strokeWidth={3}
                  className="text-white"
                />
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** A small list that opens beside a palette tool, e.g. edge types or groups. */
function ToolMenu({
  tool,
  items,
  k,
}: {
  tool: Tool;
  items: readonly { label: string; swatch: ReactNode }[];
  k: number;
}) {
  if (k <= 0) return null;
  const [, y] = toolAt(tool);
  const top = y - 22;
  const x = PALETTE_RIGHT + 12;
  return (
    <g
      opacity={Math.min(1, k * 2)}
      transform={`translate(${x} ${top}) scale(${Math.max(0.001, backOut(k))}) translate(${-x} ${-top})`}
    >
      <rect
        x={x}
        y={top}
        width={150}
        height={items.length * 38 + 8}
        rx={12}
        className="fill-white"
      />
      {items.map((item, i) => (
        <g key={item.label}>
          {item.swatch}
          <text
            x={x + 44}
            y={top + 28 + i * 38}
            fontSize={15}
            fontWeight={700}
            className="fill-navy-taupe"
          >
            {item.label}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Where a tool menu's `i`th item sits, for the cursor. */
const menuItemAt = (tool: Tool, i: number): Point => [
  PALETTE_RIGHT + 60,
  toolAt(tool)[1] - 22 + 23 + i * 38,
];

const EDGE_STROKES = ['stroke-edge-1', 'stroke-edge-2'] as const;
const EDGE_FILLS = ['fill-edge-1', 'fill-edge-2'] as const;
const GROUP_FILLS = ['fill-cat-1', 'fill-cat-2'] as const;

const edgeMenu = (tool: Tool = 'edge') =>
  TEXT.edgeTypes.map((label, i) => {
    const y = toolAt(tool)[1] - 22 + 23 + i * 38;
    const x = PALETTE_RIGHT + 24;
    return {
      label,
      swatch: (
        <line
          x1={x}
          y1={y}
          x2={x + 22}
          y2={y}
          className={EDGE_STROKES[i]}
          strokeWidth={6}
          strokeLinecap="round"
        />
      ),
    };
  });

const groupMenu = () =>
  TEXT.groups.map((label, i) => {
    const y = toolAt('groups')[1] - 22 + 23 + i * 38;
    return {
      label,
      swatch: (
        <circle
          cx={PALETTE_RIGHT + 35}
          cy={y}
          r={10}
          className={GROUP_FILLS[i]}
        />
      ),
    };
  });

/** The quick-add box that opens beside the add tool and stays open. */
function NameField({ text, k = 1 }: { text: string; k?: number }) {
  if (k <= 0) return null;
  const [, y] = toolAt('add');
  const x = PALETTE_RIGHT + 12;
  return (
    <g opacity={Math.min(1, k * 2)}>
      <rect
        x={x}
        y={y - 22}
        width={250}
        height={44}
        rx={10}
        className="fill-white"
      />
      <text
        x={x + 14}
        y={y + 5}
        fontSize={14}
        fontWeight={text === '' ? 600 : 800}
        className={text === '' ? 'fill-navy-taupe/40' : 'fill-navy-taupe'}
      >
        {text === '' ? TEXT.placeholder : text}
      </text>
    </g>
  );
}

const DRAWER = {
  width: 228,
  x: CONTENT.right - 12 - 228,
  top: STAGE.y + 10,
  bottom: NAVIGATION_TOP - 10,
} as const;

/**
 * The inspector: a card that slides in from the end edge when one node or
 * edge is selected, titled with its name, holding its attribute form and a
 * delete button. It stops above the navigation toolbar.
 */
function Drawer({
  k,
  title,
  children,
}: {
  k: number;
  title: string;
  children?: ReactNode;
}) {
  if (k <= 0) return null;
  const x = lerp(CONTENT.right + 10, DRAWER.x, k);
  return (
    <g transform={`translate(${x - DRAWER.x} 0)`}>
      <rect
        x={DRAWER.x}
        y={DRAWER.top}
        width={DRAWER.width}
        height={DRAWER.bottom - DRAWER.top}
        rx={16}
        className="fill-white"
      />
      <text
        x={DRAWER.x + 20}
        y={DRAWER.top + 32}
        fontSize={19}
        fontWeight={900}
        className="fill-navy-taupe"
      >
        {title}
      </text>
      <line
        x1={DRAWER.x}
        y1={DRAWER.top + 50}
        x2={DRAWER.x + DRAWER.width}
        y2={DRAWER.top + 50}
        className="stroke-navy-taupe/10"
        strokeWidth={2}
      />
      {children}
      <line
        x1={DRAWER.x}
        y1={DRAWER.bottom - 52}
        x2={DRAWER.x + DRAWER.width}
        y2={DRAWER.bottom - 52}
        className="stroke-navy-taupe/10"
        strokeWidth={2}
      />
      <rect
        x={DRAWER.x + 20}
        y={DRAWER.bottom - 42}
        width={96}
        height={32}
        rx={8}
        className="fill-neon-coral"
      />
      <Trash2
        x={DRAWER.x + 30}
        y={DRAWER.bottom - 34}
        width={16}
        height={16}
        strokeWidth={2.4}
        className="text-white"
      />
      <text
        x={DRAWER.x + 52}
        y={DRAWER.bottom - 21}
        fontSize={13}
        fontWeight={800}
        className="fill-white"
      >
        {TEXT.remove}
      </text>
    </g>
  );
}

function FieldLabel({ y, text }: { y: number; text: string }) {
  return (
    <text
      x={DRAWER.x + 20}
      y={y}
      fontSize={14}
      fontWeight={800}
      className="fill-navy-taupe"
    >
      {text}
    </text>
  );
}

/** A row of choices in the inspector, `chosen` filled as it is picked. */
function Options({
  y,
  options,
  chosen,
  k,
}: {
  y: number;
  options: readonly string[];
  chosen: number;
  k: number;
}) {
  return (
    <>
      {options.map((label, i) => {
        const x = DRAWER.x + 20 + i * 66;
        const on = i === chosen ? k : 0;
        return (
          <g key={label}>
            <rect
              x={x}
              y={y}
              width={60}
              height={30}
              rx={15}
              className={on > 0.5 ? 'fill-sea-serpent' : 'fill-navy-taupe/10'}
            />
            <text
              x={x + 30}
              y={y + 20}
              textAnchor="middle"
              fontSize={12}
              fontWeight={800}
              className={on > 0.5 ? 'fill-white' : 'fill-navy-taupe'}
            >
              {label}
            </text>
          </g>
        );
      })}
    </>
  );
}

const optionAt = (y: number, i: number): Point => [
  DRAWER.x + 50 + i * 66,
  y + 15,
];

/** A tap that starts an edge pulses until the second tap lands. */
const pulseFor = (t: number, from: number, to: number) =>
  t >= from && t < to ? t - from : undefined;

/**
 * Shows a network composer where the interviewer types four names to add four
 * alters, draws edges between two pairs of alters, and then puts two alters in
 * a group, all on the same canvas.
 */
export const NetworkComposerIntroScene = defineScene(8.0, ({ t }) => {
  const people = [
    { label: NAMES.sam, typing: 0.8, to: at(NAMES.sam) },
    { label: NAMES.ana, typing: 1.5, to: at(NAMES.ana) },
    { label: NAMES.jo, typing: 2.2, to: at(NAMES.jo) },
    { label: NAMES.kai, typing: 2.9, to: at(NAMES.kai) },
  ].map((p, i) => {
    const added = p.typing + 0.4;
    const spread = settle(segment(t, added, 1.0));
    const start: Point = [CANVAS.x + (i - 1.5) * 12, CANVAS.y + (i % 2) * 10];
    return {
      ...p,
      added,
      k: backOut(segment(t, added, 0.35)),
      now: [
        lerp(start[0], p.to[0], spread),
        lerp(start[1], p.to[1], spread),
      ] as Point,
    };
  });
  const position = (label: string) =>
    people.find((p) => p.label === label)?.now ?? [CANVAS.x, CANVAS.y];
  const typing = people.find((p) => t >= p.typing && t < p.added);
  const fieldOpen = t >= 0.5 && t < 3.5 ? 1 : 0;
  const tool: Tool =
    t < 0.5 ? 'select' : t < 3.5 ? 'add' : t < 6.2 ? 'edge' : 'groups';
  const family = [
    { label: NAMES.sam, at: 6.7 },
    { label: NAMES.ana, at: 7.1 },
  ].filter((m) => t >= m.at);
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} />
        {family.length > 0 ? (
          <Hull points={family.map((m) => position(m.label))} color={1} k={1} />
        ) : null}
        <Edge
          from={position(NAMES.sam)}
          to={position(NAMES.ana)}
          k={smooth(segment(t, 4.5, 0.3))}
        />
        <Edge
          from={position(NAMES.jo)}
          to={position(NAMES.kai)}
          k={smooth(segment(t, 5.5, 0.3))}
        />
        {people.map((p) => (
          <CanvasNode
            key={p.label}
            at={p.now}
            label={p.label}
            k={p.k}
            r={24}
            pulse={
              p.label === NAMES.sam
                ? pulseFor(t, 4.0, 4.5)
                : p.label === NAMES.jo
                  ? pulseFor(t, 5.0, 5.5)
                  : undefined
            }
          />
        ))}
        <Palette
          active={[tool, 'layout']}
          tint={tool === 'edge' ? EDGE_FILLS[0] : GROUP_FILLS[0]}
        />
        <NameField
          k={fieldOpen}
          text={typing ? typed(t, typing.label, typing.typing) : ''}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: toolAt('add'), at: 0.5 },
          { to: toolAt('edge'), at: 3.5 },
          { to: at(NAMES.sam), at: 4.0 },
          { to: at(NAMES.ana), at: 4.5 },
          { to: at(NAMES.jo), at: 5.0 },
          { to: at(NAMES.kai), at: 5.5 },
          { to: toolAt('groups'), at: 6.2 },
          { to: at(NAMES.sam), at: 6.7 },
          { to: at(NAMES.ana), at: 7.1 },
        ]}
        leave={7.5}
      />
    ),
  };
});

/**
 * Shows the network composer's tool palette with a numbered pin beside each
 * tool, matching the numbered list, and highlights each tool in turn.
 */
export const NetworkComposerToolsScene = defineScene(9.6, ({ t }) => {
  const dx = STAGE_CENTER_X - 120 - (PALETTE.x + PALETTE.width / 2);
  const pinX = PALETTE_RIGHT + dx + 110;
  const lit = t >= 2.2 ? Math.floor((t - 2.2) / 1.0) : -1;
  const litTool = TOOLS[lit];
  return {
    body: (
      <>
        <g transform={`translate(${dx} 0)`}>
          <Palette
            active={litTool === undefined ? ['select'] : [litTool.key]}
          />
        </g>
        {TOOLS.map(({ key }, i) => {
          const [, y] = toolAt(key);
          return (
            <CalloutPin
              key={key}
              n={i + 1}
              at={[pinX, y]}
              to={[PALETTE_RIGHT + dx + 2, y]}
              k={smooth(segment(t, 0.3 + i * 0.2, 0.35))}
              lit={i === lit ? smooth(segment(t, 2.2 + i * 1.0, 0.2)) : 0}
              label={TEXT.tools[i] ?? ''}
            />
          );
        })}
      </>
    ),
  };
});

/**
 * Shows a network composer with two node types, where each add node button
 * shows the button label of its node type. The interviewer opens the name box
 * with the first button and types three names. Each name is saved to the quick
 * add attribute and becomes a node on the next free spot of the grid while the
 * name box stays open.
 */
export const NetworkComposerAddScene = defineScene(5.6, ({ t }) => {
  const names = [
    { label: NAMES.sam, typing: 0.9 },
    { label: NAMES.ana, typing: 1.9 },
    { label: NAMES.jo, typing: 2.9 },
  ].map((n) => ({ ...n, added: n.typing + 0.5 }));
  const typing = names.find((n) => t >= n.typing && t < n.added);
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} />
        {Array.from({ length: 6 }, (_, i) => {
          const [x, y] = gridCell(i);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={20}
              className="fill-none stroke-white/30"
              strokeWidth={2}
              strokeDasharray="4 5"
            />
          );
        })}
        {names.map((n, i) => (
          <CanvasNode
            key={n.label}
            at={gridCell(i)}
            label={n.label}
            r={22}
            k={backOut(segment(t, n.added, 0.35))}
          />
        ))}
        <Palette
          tools={TWO_TYPE_TOOLS}
          active={[t >= 0.5 ? 'add' : 'select']}
        />
        <NameField
          k={t >= 0.5 ? 1 : 0}
          text={typing ? typed(t, typing.label, typing.typing) : ''}
        />
        {(['add', 'addPlace'] as const).map((tool, i) => (
          <Chip
            key={tool}
            x={PALETTE_RIGHT + 80}
            y={toolAt(tool, TWO_TYPE_TOOLS)[1]}
            text={TEXT.addButtons[i] ?? ''}
            size={13}
            k={backOut(segment(t, 0.2, 0.35)) * (t < 0.5 ? 1 : 0)}
          />
        ))}
        <Chip
          x={PALETTE_RIGHT + 137}
          y={toolAt('add')[1] + 46}
          text={TEXT.quickAdd}
          size={13}
          k={backOut(segment(t, 1.5, 0.35))}
        />
      </>
    ),
    overlay: (
      <Click t={t} stops={[{ to: toolAt('add'), at: 0.5 }]} leave={1.0} />
    ),
  };
});

/**
 * Shows a network composer where the interviewer drags two nodes to new places,
 * and the layout shows each node's new position as x and y coordinates.
 */
export const NetworkComposerPositionsScene = defineScene(5.2, ({ t }) => {
  const sam = smooth(segment(t, 0.8, 1.0));
  const ana = smooth(segment(t, 2.6, 1.0));
  const samAt: Point = [
    lerp(gridCell(0)[0], at(NAMES.sam)[0], sam),
    lerp(gridCell(0)[1], at(NAMES.sam)[1], sam),
  ];
  const anaAt: Point = [
    lerp(gridCell(1)[0], at(NAMES.ana)[0] + 60, ana),
    lerp(gridCell(1)[1], at(NAMES.ana)[1] + 20, ana),
  ];
  const moving = t < 2.4 ? samAt : anaAt;
  const [x, y] = normalised(moving);
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} />
        <CanvasNode
          at={samAt}
          label={NAMES.sam}
          r={22}
          ring={t < 2.4 ? 1 : 0}
        />
        <CanvasNode
          at={anaAt}
          label={NAMES.ana}
          r={22}
          ring={t >= 2.4 ? 1 : 0}
        />
        <CanvasNode at={gridCell(2)} label={NAMES.jo} r={22} />
        <Palette active={['select']} />
        <Chip
          x={STAGE.right - 130}
          y={STAGE.y + 34}
          text={TEXT.layout}
          size={13}
          k={backOut(segment(t, 0.4, 0.35))}
        />
        <Chip
          x={STAGE.right - 130}
          y={STAGE.y + 76}
          text={`x ${x}  ·  y ${y}`}
          size={15}
          fill="fill-white/20"
          ink="fill-white"
          k={backOut(segment(t, 0.6, 0.35))}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: gridCell(0), at: 0.7, ring: false },
          { to: at(NAMES.sam), at: 1.8, glide: 1.0, ring: false },
          { to: gridCell(1), at: 2.5, ring: false },
          {
            to: [at(NAMES.ana)[0] + 60, at(NAMES.ana)[1] + 20],
            at: 3.6,
            glide: 1.0,
            ring: false,
          },
        ]}
        leave={4.0}
      />
    ),
  };
});

/**
 * Shows a network composer where switching on automatic layout spreads the
 * nodes out from a grid while keeping grouped nodes together, and switching it
 * off leaves the nodes where they are.
 */
export const NetworkComposerAutoLayoutScene = defineScene(6.0, ({ t }) => {
  const running = t >= 0.6 && t < 4.0;
  const k = settle(Math.min(Math.max(t - 0.7, 0), 3.3) / 2.0);
  const place = (label: string, i: number): Point => [
    lerp(gridCell(i)[0], at(label)[0], k),
    lerp(gridCell(i)[1], at(label)[1], k),
  ];
  const positions = PEOPLE.map((p, i) => ({
    label: p.label,
    at: place(p.label, i),
  }));
  const pos = (label: string) =>
    positions.find((p) => p.label === label)?.at ?? [CANVAS.x, CANVAS.y];
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} />
        <Hull
          points={[pos(NAMES.sam), pos(NAMES.ana), pos(NAMES.jo)]}
          color={1}
          k={1}
        />
        <Edge from={pos(NAMES.sam)} to={pos(NAMES.ana)} />
        <Edge from={pos(NAMES.jo)} to={pos(NAMES.kai)} />
        <Edge from={pos(NAMES.kai)} to={pos(NAMES.lin)} type={2} />
        {positions.map((p) => (
          <CanvasNode key={p.label} at={p.at} label={p.label} r={22} />
        ))}
        <Palette active={running ? ['select', 'layout'] : ['select']} />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: toolAt('layout'), at: 0.6 },
          { to: toolAt('layout'), at: 4.0, glide: 0.4 },
        ]}
        leave={4.6}
      />
    ),
  };
});

/**
 * Shows a network composer where the interviewer picks the Family group and
 * taps three nodes, then picks the Work group and taps three more, and a shaded
 * outline grows around each group, with one node in both groups.
 */
export const NetworkComposerGroupsScene = defineScene(6.4, ({ t }) => {
  const family = [
    { label: NAMES.sam, at: 1.5 },
    { label: NAMES.ana, at: 1.9 },
    { label: NAMES.jo, at: 2.3 },
  ].filter((m) => t >= m.at);
  const work = [
    { label: NAMES.jo, at: 4.0 },
    { label: NAMES.kai, at: 4.4 },
    { label: NAMES.lin, at: 4.8 },
  ].filter((m) => t >= m.at);
  const menu = t >= 0.5 && t < 1.0 ? 1 : t >= 3.0 && t < 3.5 ? 1 : 0;
  const group = t < 3.5 ? 0 : 1;
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} />
        {family.length > 0 ? (
          <Hull points={family.map((m) => at(m.label))} color={1} k={1} />
        ) : null}
        {work.length > 0 ? (
          <Hull points={work.map((m) => at(m.label))} color={2} k={1} />
        ) : null}
        {PEOPLE.map((p) => (
          <CanvasNode key={p.label} at={p.at} label={p.label} r={24} />
        ))}
        <Palette
          active={[t >= 1.0 ? 'groups' : 'select']}
          tint={GROUP_FILLS[group]}
        />
        <ToolMenu tool="groups" items={groupMenu()} k={menu} />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: toolAt('groups'), at: 0.5 },
          { to: menuItemAt('groups', 0), at: 1.0, glide: 0.4 },
          { to: at(NAMES.sam), at: 1.5, glide: 0.4 },
          { to: at(NAMES.ana), at: 1.9, glide: 0.35 },
          { to: at(NAMES.jo), at: 2.3, glide: 0.35 },
          { to: toolAt('groups'), at: 3.0 },
          { to: menuItemAt('groups', 1), at: 3.5, glide: 0.4 },
          { to: at(NAMES.jo), at: 4.0, glide: 0.4 },
          { to: at(NAMES.kai), at: 4.4, glide: 0.35 },
          { to: at(NAMES.lin), at: 4.8, glide: 0.35 },
        ]}
        leave={5.3}
      />
    ),
  };
});

/**
 * Shows a network composer where selecting a node opens a panel titled with its
 * name, and the interviewer answers the panel's fields, which are saved as they
 * are given.
 */
export const NetworkComposerInspectorScene = defineScene(5.4, ({ t }) => {
  const open = smooth(segment(t, 0.8, 0.4));
  const closeY = DRAWER.top + 76;
  const nicknameY = DRAWER.top + 134;
  const close = t >= 1.9 ? 1 : 0;
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} x={CANVAS.x + SHIFT} />
        <Edge from={at(NAMES.sam, SHIFT)} to={at(NAMES.ana, SHIFT)} />
        <Edge from={at(NAMES.jo, SHIFT)} to={at(NAMES.kai, SHIFT)} />
        {PEOPLE.slice(0, 4).map((p) => (
          <CanvasNode
            key={p.label}
            at={at(p.label, SHIFT)}
            label={p.label}
            r={24}
            ring={p.label === NAMES.sam && t >= 0.7 ? 1 : 0}
          />
        ))}
        <Palette active={['select']} />
        <Drawer k={open} title={NAMES.sam}>
          <FieldLabel y={closeY - 10} text={TEXT.closeness} />
          <Options y={closeY} options={['1', '2', '3']} chosen={2} k={close} />
          <FieldLabel y={nicknameY - 10} text={TEXT.nickname} />
          <rect
            x={DRAWER.x + 20}
            y={nicknameY}
            width={DRAWER.width - 40}
            height={34}
            rx={8}
            className="stroke-navy-taupe/30 fill-none"
            strokeWidth={2}
          />
          <text
            x={DRAWER.x + 32}
            y={nicknameY + 22}
            fontSize={14}
            fontWeight={700}
            className="fill-navy-taupe"
          >
            {typed(t, TEXT.nicknameValue, 2.7)}
          </text>
        </Drawer>
        <Chip
          x={DRAWER.x + DRAWER.width / 2}
          y={nicknameY + 48}
          text={TEXT.savedAsYouGo}
          size={13}
          fill="fill-sea-green"
          ink="fill-white"
          k={backOut(segment(t, 3.6, 0.35))}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: at(NAMES.sam, SHIFT), at: 0.7 },
          { to: optionAt(closeY, 2), at: 1.9 },
          { to: [DRAWER.x + 60, nicknameY + 17], at: 2.6, glide: 0.5 },
        ]}
        leave={3.3}
      />
    ),
  };
});

/**
 * Shows a network composer where selecting an edge opens a panel titled with
 * its connection type's label, and the interviewer answers the question in it.
 */
export const NetworkComposerEdgeInspectorScene = defineScene(4.6, ({ t }) => {
  const open = smooth(segment(t, 0.8, 0.4));
  const selected = t >= 0.7;
  const from = at(NAMES.sam, SHIFT);
  const to = at(NAMES.ana, SHIFT);
  const talkY = DRAWER.top + 76;
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} x={CANVAS.x + SHIFT} />
        {selected ? (
          <line
            x1={from[0]}
            y1={from[1]}
            x2={to[0]}
            y2={to[1]}
            className="stroke-white"
            strokeWidth={14}
            strokeLinecap="round"
          />
        ) : null}
        <Edge from={from} to={to} />
        <Edge from={at(NAMES.jo, SHIFT)} to={at(NAMES.kai, SHIFT)} type={2} />
        {PEOPLE.slice(0, 4).map((p) => (
          <CanvasNode
            key={p.label}
            at={at(p.label, SHIFT)}
            label={p.label}
            r={24}
          />
        ))}
        <Palette active={['select']} />
        <Drawer k={open} title={TEXT.edgeTypes[0]}>
          <FieldLabel y={talkY - 10} text={TEXT.talk} />
          <Options
            y={talkY}
            options={TEXT.talkOptions}
            chosen={1}
            k={t >= 1.9 ? 1 : 0}
          />
        </Drawer>
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: midpoint(from, to), at: 0.7 },
          { to: optionAt(talkY, 1), at: 1.9 },
        ]}
        leave={2.5}
      />
    ),
  };
});

/**
 * Shows a network composer where the interviewer picks Friends from the draw
 * edge menu, taps pairs of nodes to connect them, taps one pair again to remove
 * its edge, and then picks Advice, a directed type, to draw an edge from the
 * first node tapped to the second, with an arrowhead at the second.
 */
export const NetworkComposerEdgesScene = defineScene(7.2, ({ t }) => {
  const menu = (t >= 0.5 && t < 1.0) || (t >= 4.8 && t < 5.3) ? 1 : 0;
  const type = t < 5.3 ? 0 : 1;
  const removed = smooth(segment(t, 4.2, 0.3));
  return {
    rail: { progress: 0.6 },
    body: (
      <>
        <Circles n={4} />
        <Edge
          from={at(NAMES.sam)}
          to={at(NAMES.ana)}
          k={smooth(segment(t, 2.0, 0.3))}
        />
        <Edge
          from={at(NAMES.ana)}
          to={at(NAMES.jo)}
          k={smooth(segment(t, 3.1, 0.3)) * (1 - removed)}
        />
        <Edge
          from={at(NAMES.jo)}
          to={at(NAMES.kai)}
          type={2}
          k={smooth(segment(t, 6.3, 0.3))}
          arrowAtTo={smooth(segment(t, 6.5, 0.3))}
        />
        {PEOPLE.map((p) => (
          <CanvasNode
            key={p.label}
            at={p.at}
            label={p.label}
            r={24}
            pulse={
              p.label === NAMES.sam
                ? pulseFor(t, 1.5, 2.0)
                : p.label === NAMES.ana
                  ? (pulseFor(t, 2.6, 3.1) ?? pulseFor(t, 3.7, 4.2))
                  : p.label === NAMES.jo
                    ? pulseFor(t, 5.8, 6.3)
                    : undefined
            }
          />
        ))}
        <Palette
          active={[t >= 1.0 ? 'edge' : 'select']}
          tint={EDGE_FILLS[type]}
        />
        <ToolMenu tool="edge" items={edgeMenu()} k={menu} />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: toolAt('edge'), at: 0.5 },
          { to: menuItemAt('edge', 0), at: 1.0, glide: 0.4 },
          { to: at(NAMES.sam), at: 1.5, glide: 0.4 },
          { to: at(NAMES.ana), at: 2.0, glide: 0.4 },
          { to: at(NAMES.ana), at: 2.6, glide: 0.2 },
          { to: at(NAMES.jo), at: 3.1, glide: 0.4 },
          { to: at(NAMES.ana), at: 3.7, glide: 0.4 },
          { to: at(NAMES.jo), at: 4.2, glide: 0.4 },
          { to: toolAt('edge'), at: 4.8 },
          { to: menuItemAt('edge', 1), at: 5.3, glide: 0.4 },
          { to: at(NAMES.jo), at: 5.8, glide: 0.4 },
          { to: at(NAMES.kai), at: 6.3, glide: 0.4 },
        ]}
        leave={6.7}
      />
    ),
  };
});
