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
 * and the card: `gap-x-3` beside it, `gap-2` above it.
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

/** The disc's radius, from hidden behind the person to joined. */
const discRadius = (held: number, { person, radius }: JoinShape) =>
  held <= 0 ? 0 : person - JOIN.hidden + (radius - person + JOIN.hidden) * held;

/**
 * The fill between the discs at the header's two ends, as deep as the discs
 * when joined and thinning with how much of their ring shows, so it goes
 * when they go behind the people.
 */
function bodyPath(held: number, shape: JoinShape) {
  const { span, person } = shape;
  const r = discRadius(held, shape);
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
function neckPath(held: number, shape: JoinShape) {
  const { person, reach, neck, span } = shape;
  const r = discRadius(held, shape);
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
};

/**
 * How firmly the join holds the header, from 0 (let go) to 1 (joined). It
 * takes hold of the first person as they arrive. Each time `who` changes it
 * lets go before the person leaves, and takes hold once the next has
 * arrived. While `who` is undefined there is nobody to hold, and the join
 * lets go. With reduced or skipped motion it stays where it is.
 */
export function useJoinGrip(
  who: string | number | undefined,
  { header, skip, reduced }: JoinGripOptions,
) {
  const still = skip || reduced;
  const join = useMotionValue(still && who !== undefined ? 1 : 0);
  // Whether anyone has been held yet: the first person is taken hold of on
  // the intro's timeline, whenever they arrive.
  const held = useRef(false);

  useEffect(() => {
    if (still || who === undefined) return undefined;
    held.current = true;
    const { delay, ...grab } = grabFor(header);
    join.set(0);
    const controls = animate(join, 1, {
      ...grab,
      delay: arrival(delay, true),
    });
    return () => {
      controls.stop();
      join.set(1);
    };
    // Once, as the header appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useRef(who);
  useEffect(() => {
    if (shown.current === who) return undefined;
    const before = shown.current;
    shown.current = who;
    const rest = who === undefined ? 0 : 1;
    if (still) {
      join.set(rest);
      return undefined;
    }

    const { delay, ...grab } = grabFor(header);
    const stops: (() => void)[] = [];
    if (before === undefined) {
      // Nobody to let go of.
      const first = !held.current;
      held.current = true;
      stops.push(
        animate(join, 1, { ...grab, delay: arrival(delay, first) }).stop,
      );
    } else {
      const { release } = MOTION;
      const letGo = release.delay + release.duration;
      stops.push(
        animate(join, [1, 1, 0], {
          duration: letGo,
          times: [0, release.delay / letGo, 1],
          ease: ['linear', release.ease],
          // Taking hold once let go: a value runs one animation at a time.
          onComplete: () => {
            if (who === undefined) return;
            stops.push(
              animate(join, 1, { ...grab, delay: delay - letGo }).stop,
            );
          },
        }).stop,
      );
    }
    return () => {
      for (const stop of stops) stop();
      join.set(rest);
    };
  }, [who, still, header, join]);

  return join;
}

type JoinedHeaderProps = {
  ref?: Ref<HTMLDivElement>;
  /** How firmly the join holds the header (see useJoinGrip). */
  join: MotionValue<number>;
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
  const disc = useTransform(() => discRadius(join.get(), shape.get()));
  const neck = useTransform(() => neckPath(join.get(), shape.get()));
  const body = useTransform(() => bodyPath(join.get(), shape.get()));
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
      {children}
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
