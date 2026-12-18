'use client';

import {
  animate,
  motion,
  type MotionStyle,
  type MotionValue,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  type ReactNode,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';

import {
  useSurfaceDepth,
  useSurfaceSeries,
} from '@codaco/fresco-ui/layout/Surface';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  arrival,
  type ChangeStyle,
  type HeaderKind,
  MOTION,
  personVariants,
} from './motion';

/**
 * The join, in px. The disc behind the person reaches `ring` beyond them;
 * the person sits `beside` the card's start edge, or `above` its top edge.
 * Where the disc meets the card the outline curves in with fillets of
 * radius `fillet`. Letting go, the disc shrinks until it is `hidden` inside
 * the person's edge, so it never shows round a person who is not quite in
 * place; meanwhile the fillets stretch into a neck that thins and parts
 * once less than `letGo` of the ring still shows, so the neck never reaches
 * a disc that cannot be seen. The join reaches `tuck` under the card so no
 * seam shows at its edge.
 *
 * `beside` and `above` are the gaps that a layout leaves between the header
 * and the card at the base text size: `gap-x-3` beside it, `gap-2` (or
 * `gap-y-2`) above it. Whether the header fits beside the card is decided
 * with the gap that is measured (see besideClearance).
 */
const JOIN = {
  ring: 14,
  hidden: 12,
  beside: 12,
  above: 8,
  fillet: 8,
  letGo: 0.15,
  tuck: 12,
} as const;

/**
 * The width, in px, that a header `width` px wide needs beside a card: the
 * header itself, the `gap` between it and the card's start edge (measured,
 * since it grows with the text size), and the disc reaching beyond its other
 * side.
 */
export const besideClearance = (width: number, gap: number) =>
  width + gap + JOIN.ring;

/** How the join takes hold of who arrives, from the start of the change. */
const grabFor = (header: HeaderKind) =>
  header === 'pair'
    ? { type: 'spring' as const, ...MOTION.pair.grab }
    : MOTION.grab;

/**
 * The join's measurements, drawn with the card's edge across +x. A header
 * longer along the edge than it is deep (two people and the edge between
 * them) has a disc at each end, `span` either side of its centre, and is
 * filled between them.
 */
type JoinShape = {
  /** Half the header's depth: a person's radius. */
  person: number;
  /** The disc's radius when joined. */
  radius: number;
  /** From the header's centre to the card's edge. */
  reach: number;
  /** From the header's centre to the centre of each end, along the edge. */
  span: number;
  /** Half the neck's width at each end, where it is narrowest, when joined. */
  neck: number;
};

const joinShape = (
  width: number,
  height: number,
  beside: boolean,
): JoinShape => {
  // Across the edge the header is joined to, and along it.
  const across = beside ? width : height;
  const along = beside ? height : width;
  const person = across / 2;
  const radius = person + JOIN.ring;
  const reach = person + (beside ? JOIN.beside : JOIN.above);
  const f = JOIN.fillet;
  return {
    person,
    radius,
    reach,
    span: Math.max(0, (along - across) / 2),
    neck: Math.sqrt(Math.max(0, (radius + f) ** 2 - (reach - f) ** 2)) - f,
  };
};

const NO_NECK = 'M0 0';

/**
 * The join takes the card's colour, which comes from how deeply the card is
 * nested among Surfaces, by the same levels Surface uses.
 */
const JOIN_FILL = {
  default: [
    'fill-surface',
    'fill-surface-1',
    'fill-surface-2',
    'fill-surface-3',
    'fill-surface-4',
  ],
  accent: [
    'fill-surface-accent',
    'fill-surface-accent-1',
    'fill-surface-accent-2',
    'fill-surface-accent-3',
    'fill-surface-accent-4',
  ],
} as const;

/**
 * The disc's radius, from let go to joined. Letting go of a person who leaves
 * where they are, the disc shrinks until it is hidden behind them, then goes.
 * Letting go of a person who moves `away`, it shrinks to nothing, since they
 * are no longer there to hide it.
 */
const discRadius = (
  held: number,
  away: boolean,
  { person, radius }: JoinShape,
) => {
  if (held <= 0) return 0;
  if (away) return radius * held;
  return person - JOIN.hidden + (radius - person + JOIN.hidden) * held;
};

/**
 * The fill between the discs at the header's two ends, as deep as the discs
 * when joined and thinning with how much of their ring shows, so it goes
 * when they go behind the people.
 */
function bodyPath(held: number, away: boolean, shape: JoinShape) {
  const { span, person } = shape;
  const r = discRadius(held, away, shape);
  const showing = Math.min(1, Math.max(0, (r - person) / JOIN.ring));
  const half = r * showing;
  if (span <= 0 || half <= 0) return NO_NECK;
  return `M${-half} ${-span}H${half}V${span}H${-half}Z`;
}

/**
 * The neck between the discs and the card's edge, with the card's edge
 * across +x at `reach`. Each outer side is a fillet: an arc touching both
 * the disc at that end and the edge, whose radius is found from the neck's
 * width as the join lets go.
 */
function neckPath(held: number, away: boolean, shape: JoinShape) {
  const { person, reach, neck, span } = shape;
  const r = discRadius(held, away, shape);
  // How much of the ring shows beyond the person.
  const showing = (r - person) / JOIN.ring;
  const w =
    neck * Math.min(1, Math.max(0, (showing - JOIN.letGo) / (1 - JOIN.letGo)));
  if (w <= 0) return NO_NECK;
  // Around each end's centre, (0, ±span): a fillet of radius f centred at
  // (reach - f, ±(w + f)) touches the edge and, at distance r + f from that
  // centre, the disc.
  const b = reach + r - w;
  const c = reach ** 2 + w ** 2 - r ** 2;
  if (b ** 2 < c) return NO_NECK;
  const f = b - Math.sqrt(b ** 2 - c);
  if (f <= 0) return NO_NECK;
  const across = span + w + f;
  const touchX = ((reach - f) * r) / (r + f);
  const touchY = span + ((w + f) * r) / (r + f);
  const edge = reach + JOIN.tuck;
  return [
    `M${edge} ${-across}`,
    `L${reach} ${-across}`,
    `A${f} ${f} 0 0 1 ${touchX} ${-touchY}`,
    `L${touchX} ${touchY}`,
    `A${f} ${f} 0 0 1 ${reach} ${across}`,
    `L${edge} ${across}Z`,
  ].join('');
}

type JoinGripOptions = {
  header: HeaderKind;
  skip: boolean;
  reduced: boolean;
  /**
   * The stage has been measured (see useJoinedFrame). Until it has, nobody
   * is shown, so there is nobody to hold.
   */
  measured: boolean;
  /**
   * The person leaving, as `who` changes, moves to a place of their own
   * elsewhere on screen (see ChangeStyle's `movesOut`): the join lets go of
   * them at once, and shrinks to nothing rather than behind them.
   */
  away?: boolean;
};

/** How firmly the join holds the header, and how it lets go. */
export type JoinGrip = {
  /** From 0 (let go) to 1 (joined). */
  held: MotionValue<number>;
  /** The join is letting go of a person who moves away. */
  away: MotionValue<boolean>;
};

/**
 * How firmly the join holds the header. It takes hold of the first person
 * once they have arrived. Each time `who` changes it lets go before the
 * person leaves, or as they leave if they move away, and takes hold once the
 * next has arrived. While `who` is undefined there is nobody to hold, and the
 * join lets go. With reduced or skipped motion it stays where it is.
 */
export function useJoinGrip(
  who: string | number | undefined,
  { header, skip, reduced, measured, away = false }: JoinGripOptions,
): JoinGrip {
  const holding = measured ? who : undefined;
  const still = skip || reduced;
  const held = useMotionValue(still && holding !== undefined ? 1 : 0);
  const letGoAway = useMotionValue(false);
  // Whether anyone has been held yet: the first person is taken hold of on
  // the intro's timeline, whenever they arrive.
  const anyoneHeld = useRef(false);
  // Read as `who` changes, from the same render.
  const movesAway = useRef(away);
  useLayoutEffect(() => {
    movesAway.current = away;
  }, [away]);

  // Nobody is shown before the first render, so the first person is taken
  // hold of like anyone who arrives after nobody.
  const shown = useRef<string | number | undefined>(undefined);
  useEffect(() => {
    if (shown.current === holding) return undefined;
    const before = shown.current;
    shown.current = holding;
    const rest = holding === undefined ? 0 : 1;
    if (still) {
      held.set(rest);
      return undefined;
    }

    const { delay, ...grab } = grabFor(header);
    const stops: (() => void)[] = [];
    // Taking hold once let go, `letGo` seconds into the change: a value runs
    // one animation at a time.
    const takeHold = (letGo: number) => () => {
      letGoAway.set(false);
      if (holding === undefined) return;
      stops.push(animate(held, 1, { ...grab, delay: delay - letGo }).stop);
    };
    if (before === undefined) {
      // Nobody to let go of.
      const first = !anyoneHeld.current;
      anyoneHeld.current = true;
      stops.push(
        animate(held, 1, { ...grab, delay: arrival(delay, first) }).stop,
      );
    } else if (movesAway.current) {
      const { duration, ease } = MOTION.releaseAway;
      letGoAway.set(true);
      stops.push(
        animate(held, 0, { duration, ease, onComplete: takeHold(duration) })
          .stop,
      );
    } else {
      const { release } = MOTION;
      const letGo = release.delay + release.duration;
      stops.push(
        animate(held, [1, 1, 0], {
          duration: letGo,
          times: [0, release.delay / letGo, 1],
          ease: ['linear', release.ease],
          onComplete: takeHold(letGo),
        }).stop,
      );
    }
    return () => {
      for (const stop of stops) stop();
      letGoAway.set(false);
      held.set(rest);
    };
  }, [holding, still, header, held, letGoAway]);

  return { held, away: letGoAway };
}

type JoinedHeaderProps = {
  ref?: Ref<HTMLDivElement>;
  /** How firmly the join holds the header (see useJoinGrip). */
  join: JoinGrip;
  /**
   * The stage has been measured (see useJoinedFrame). Until it has, nobody
   * is shown: which edge they join, and so which way they arrive from, is
   * not yet known.
   */
  measured: boolean;
  /** The header's width and height, in px, from useJoinedFrame. */
  width: number;
  height: number;
  rtl: boolean;
  /** The header sits beside the card's start edge; otherwise above it. */
  beside: boolean;
  className?: string;
  style?: MotionStyle;
  /** The join's opacity. */
  joinOpacity?: MotionValue<number> | number;
  /**
   * Who the header shows, in its one grid cell: people coming and going
   * share it (see JoinedPerson).
   */
  children: ReactNode;
};

/**
 * Who a card is about, joined to the card by a shape drawn in the card's
 * colour. Lay the header out beside the card's start edge or above its top
 * edge, at the gaps given for JOIN, and take its size and the stage's
 * reading from useJoinedFrame.
 */
export function JoinedHeader({
  ref,
  join,
  measured,
  width,
  height,
  rtl,
  beside,
  className,
  style,
  joinOpacity = 1,
  children,
}: JoinedHeaderProps) {
  // The card beside this header is rendered at this depth and series.
  const surfaceDepth = useSurfaceDepth();
  const surfaceSeries = useSurfaceSeries();
  const joinFill =
    JOIN_FILL[surfaceSeries][Math.min(Math.max(surfaceDepth, 0), 4)];

  const shape = useMotionValue(joinShape(width, height, beside));
  useLayoutEffect(() => {
    shape.set(joinShape(width, height, beside));
  }, [shape, width, height, beside]);
  const disc = useTransform(() =>
    discRadius(join.held.get(), join.away.get(), shape.get()),
  );
  const neck = useTransform(() =>
    neckPath(join.held.get(), join.away.get(), shape.get()),
  );
  const body = useTransform(() =>
    bodyPath(join.held.get(), join.away.get(), shape.get()),
  );
  const { span } = joinShape(width, height, beside);

  // The join is drawn towards +x, then turned to face the card.
  const facing = beside ? (rtl ? 'scale(-1 1)' : '') : 'rotate(90)';

  return (
    <motion.div
      ref={ref}
      data-slide-header
      className={cx(
        // Above the card, so the join covers the card's shadow where they
        // meet.
        // People coming and going share its one cell, so it takes the size
        // of who it shows.
        'relative z-10 grid shrink-0 origin-top',
        className,
      )}
      style={style}
    >
      <motion.svg
        aria-hidden
        className={cx('absolute inset-0 size-full overflow-visible', joinFill)}
        style={{ opacity: joinOpacity }}
      >
        <g transform={`translate(${width / 2} ${height / 2}) ${facing}`}>
          <motion.circle cy={-span} r={disc} />
          <motion.circle cy={span} r={disc} />
          <motion.path d={body} />
          <motion.path d={neck} />
        </g>
      </motion.svg>
      {measured && children}
    </motion.div>
  );
}

type JoinedPersonProps = {
  change: ChangeStyle;
  /**
   * The person has been on screen elsewhere until now, such as in a list,
   * and a layout animation that the two places share (`layoutId`) moves
   * them into the header. They do not also arrive along the join.
   */
  movesIn?: boolean;
  children: ReactNode;
};

/**
 * One person in a JoinedHeader. Give each person their own key inside an
 * AnimatePresence whose `custom` is the change, so the person leaving takes
 * its style.
 */
export function JoinedPerson({
  change,
  movesIn = false,
  children,
}: JoinedPersonProps) {
  return (
    // The header lets presses through to the card; the person takes them,
    // to reveal a name too long to show in full.
    <motion.div
      className="pointer-events-auto relative flex items-center justify-center [grid-area:1/1]"
      custom={change}
      variants={personVariants}
      initial={movesIn ? false : 'enter'}
      animate="rest"
      exit="leave"
    >
      {children}
    </motion.div>
  );
}
