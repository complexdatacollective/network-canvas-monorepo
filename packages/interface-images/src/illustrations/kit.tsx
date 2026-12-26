import type { ReactNode } from 'react';

/**
 * Shared vocabulary for the stage illustrations. Every illustration is drawn
 * on a 400 × 300 canvas and is often shown about 160px wide, so a shape
 * smaller than about 8 units, or a line thinner than about 3, disappears.
 *
 * Nothing here may use an `id` (so no gradients, masks, clip paths or
 * markers): the same illustration appears many times on one page in different
 * colours, and duplicate ids would resolve to the first copy.
 */
const WIDTH = 400;
const HEIGHT = 300;

/**
 * The visible area: the canvas and a margin around it, so that rounded corners
 * and borders never cut into a drawing. Only a backdrop that covers the whole
 * image, such as a map, is drawn in the margin.
 */
export const FRAME = { x: -14, y: -10.5, width: 428, height: 321 } as const;

/** Interview theme tokens. Illustrations never name a raw colour. */
export const color = {
  background: 'var(--background)',
  surface: 'var(--surface)',
  surfaceRaised: 'var(--surface-2)',
  input: 'var(--input)',
  ink: 'var(--text)',
  primary: 'var(--primary)',
  accent: 'var(--accent)',
  destructive: 'var(--destructive)',
  selected: 'var(--selected)',
} as const;

const nodeFill = (slot: number) => `var(--illustration-node-${slot})`;
export const edgeFill = (slot: number) => `var(--illustration-edge-${slot})`;
/** The colour that an ordinal scale fades from. */
export const ordinalFill = 'var(--illustration-ordinal)';
/** The colour of the medical condition that a pedigree shows. */
export const conditionFill = 'var(--illustration-condition)';
/** The colour that a map stage gives to the areas that can be chosen. */
export const areaFill = 'var(--illustration-area)';
const shade = (value: string) => `oklch(from ${value} calc(l - 0.07) c h)`;

type Point = { x: number; y: number };

/** What a network stage is configured to draw its canvas on. */
type CanvasBackgroundSetting = 'circles' | 'blank' | { imageUrl: string };

export type CanvasIllustrationProps = { background?: CanvasBackgroundSetting };

/**
 * How many times larger than the illustration the canvas of an interview is. A
 * responsive SVG background sizes its labels and lines in pixels, so it is laid
 * out at the larger size and scaled down with everything else.
 */
const CANVAS_SCALE = 3;

export const CanvasBackground = ({
  setting,
  x = WIDTH / 2,
  opacity = 0.1,
}: {
  setting: CanvasBackgroundSetting;
  /** The centre of the circles. */
  x?: number;
  /** The strength of the circles. */
  opacity?: number;
}) => {
  if (setting === 'blank') return null;
  if (setting === 'circles') {
    return (
      <g fill={color.ink} fillOpacity={opacity}>
        {[138, 92, 46].map((r) => (
          <circle key={r} cx={x} cy={HEIGHT / 2} r={r} />
        ))}
      </g>
    );
  }
  return (
    <image
      href={setting.imageUrl}
      width={FRAME.width * CANVAS_SCALE}
      height={FRAME.height * CANVAS_SCALE}
      transform={`translate(${FRAME.x} ${FRAME.y}) scale(${1 / CANVAS_SCALE})`}
      preserveAspectRatio="xMidYMid meet"
    />
  );
};

type NodeProps = Point & {
  r?: number;
  /** Which of the stage's node colours to use; slots repeat the colours. */
  slot?: number;
  /** Overrides the slot, for a node that is not one of the stage's own. */
  fill?: string;
  shape?: 'circle' | 'square' | 'diamond';
  /** The interview's ring for a selected or highlighted node. */
  selected?: boolean;
  label?: boolean;
  opacity?: number;
};

/** A network node: two-tone like the interview's, with bars for its name. */
export const Node = ({
  x,
  y,
  r = 26,
  slot = 0,
  fill = nodeFill(slot),
  shape = 'circle',
  selected = false,
  label = true,
  opacity,
}: NodeProps) => {
  const corner = r * 0.5;
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      {shape === 'circle' && (
        <>
          {selected && (
            <circle
              r={r + 2.5}
              fill="none"
              stroke={color.selected}
              strokeWidth={6}
            />
          )}
          <circle r={r} fill={fill} />
          <path
            d={`M${-r} 0A${r} ${r} 0 0 0 ${r} 0Z`}
            transform="rotate(-35)"
            style={{ fill: shade(fill) }}
          />
        </>
      )}
      {shape !== 'circle' && (
        <g
          transform={shape === 'diamond' ? 'rotate(45) scale(.85)' : undefined}
        >
          {selected && (
            <rect
              x={-r - 2.5}
              y={-r - 2.5}
              width={r * 2 + 5}
              height={r * 2 + 5}
              rx={corner + 2.5}
              fill="none"
              stroke={color.selected}
              strokeWidth={6}
            />
          )}
          <rect
            x={-r}
            y={-r}
            width={r * 2}
            height={r * 2}
            rx={corner}
            fill={fill}
          />
          <path
            d={`M${-r} ${r - corner}L${r} ${corner - r}V${r - corner}A${corner} ${corner} 0 0 1 ${r - corner} ${r}H${-r + corner}A${corner} ${corner} 0 0 1 ${-r} ${r - corner}Z`}
            style={{ fill: shade(fill) }}
          />
        </g>
      )}
      {label && (
        <>
          <Bar x={-r * 0.55} y={-r * 0.27} width={r * 1.1} height={r * 0.2} />
          <Bar x={-r * 0.35} y={r * 0.1} width={r * 0.7} height={r * 0.2} />
        </>
      )}
    </g>
  );
};

type EdgeProps = {
  from: Point;
  to: Point;
  slot?: number;
  stroke?: string;
  width?: number;
  opacity?: number;
};

/** A tie between two centres. Draw edges before nodes, so nodes cover the ends. */
export const Edge = ({
  from,
  to,
  slot = 0,
  stroke = edgeFill(slot),
  width = 5,
  opacity,
}: EdgeProps) => (
  <line
    x1={from.x}
    y1={from.y}
    x2={to.x}
    y2={to.y}
    stroke={stroke}
    strokeWidth={width}
    strokeLinecap="round"
    opacity={opacity}
  />
);

/**
 * A line of writing. Illustrations contain no words, so none need translating.
 * It is see-through, so it takes on the hue of whatever is behind it.
 */
export const Bar = ({
  x,
  y,
  width,
  height = 7,
  fill = color.ink,
}: Point & {
  width: number;
  height?: number;
  fill?: string;
}) => (
  <rect
    x={x}
    y={y}
    width={width}
    height={height}
    rx={height / 2}
    fill={fill}
    fillOpacity={0.45}
  />
);

/** The question at the top of a prompt-led stage. */
export const Prompt = ({
  x = WIDTH / 2,
  y = 20,
  width = 200,
}: Partial<Point> & { width?: number }) => (
  <Bar x={x - width / 2} y={y} width={width} height={10} />
);

/** A card or panel that sits on the interview's background. */
export const Panel = ({
  x,
  y,
  width,
  height,
  radius = 16,
  fill = color.surface,
  children,
}: Point & {
  width: number;
  height: number;
  radius?: number;
  fill?: string;
  /** Drawn in the panel's own coordinates, from its top left corner. */
  children?: ReactNode;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width={width} height={height} rx={radius} fill={fill} />
    {children}
  </g>
);

/** The outlined, dark box of a form control. */
export const Control = ({
  x,
  y,
  width,
  height = 26,
  radius = height / 2,
  active = false,
  children,
}: Point & {
  width: number;
  height?: number;
  radius?: number;
  /** Outlined in the primary colour: chosen, or being typed in. */
  active?: boolean;
  children?: ReactNode;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect
      x={1.5}
      y={1.5}
      width={width - 3}
      height={height - 3}
      rx={radius - 1.5}
      fill={color.input}
      stroke={active ? color.primary : color.ink}
      strokeOpacity={active ? 1 : 0.28}
      strokeWidth={3}
    />
    {children}
  </g>
);

/** A radio button centred on (x, y). */
export const Radio = ({
  x,
  y,
  r = 7,
  checked = false,
}: Point & { r?: number; checked?: boolean }) => (
  <g>
    <circle
      cx={x}
      cy={y}
      r={r}
      fill={color.input}
      stroke={checked ? color.primary : color.ink}
      strokeOpacity={checked ? 1 : 0.4}
      strokeWidth={3}
    />
    {checked && <circle cx={x} cy={y} r={r * 0.5} fill={color.primary} />}
  </g>
);

const pairFrom = { x: 122, y: 122 };
const pairTo = { x: 278, y: 122 };

/** A census question's answers, in a card with the pair joined to its top. */
export const PairCard = ({
  tieWidth,
  children,
}: {
  tieWidth: number;
  /** The answers, drawn from the card's top left corner. It is 328 × 88. */
  children: ReactNode;
}) => (
  <>
    <path
      d="M64.7 178V174A10 10 0 0 0 72.8 158.1A61 61 0 0 1 122 61H278A61 61 0 0 1 327.2 158.1A10 10 0 0 0 335.3 174V178Z"
      fill={color.surface}
    />
    <Edge from={pairFrom} to={pairTo} width={tieWidth} />
    <Node {...pairFrom} r={52} slot={0} />
    <Node {...pairTo} r={52} slot={1} />
    <Panel x={36} y={174} width={328} height={88} radius={22}>
      {children}
    </Panel>
  </>
);

const waiting = [
  { x: 134, slot: 1 },
  { x: 200, slot: 0 },
  { x: 266, slot: 2 },
];

/** The drawer of people still to be placed. It is 86 high. */
export const NodeDrawer = ({ y }: { y: number }) => (
  <>
    {/* Its shadow, where it rests on what is behind it. */}
    <Panel
      x={81}
      y={y}
      width={238}
      height={90}
      radius={27}
      fill={color.background}
    />
    <Panel x={85} y={y} width={230} height={86} radius={24} />
    {waiting.map(({ x, slot }) => (
      <Node key={x} x={x} y={y + 43} r={28} slot={slot} />
    ))}
  </>
);
