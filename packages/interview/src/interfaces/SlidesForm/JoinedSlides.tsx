'use client';

import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type Variants,
} from 'motion/react';
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  JoinedHeader,
  JoinedPerson,
  useJoinGrip,
} from '../../components/Joined/JoinedHeader';
import {
  arrival,
  type ChangeStyle,
  changeStyle,
  type HeaderKind,
  MOTION,
  REDUCED,
  useJoinedMotionMode,
} from '../../components/Joined/motion';
import { useJoinedFrame } from '../../components/Joined/useJoinedFrame';
import type { Direction } from '../../types';

const answersVariants: Variants = {
  rest: { opacity: 1, y: 0 },
  leave: ({ forward, reduced }: ChangeStyle) =>
    reduced
      ? { opacity: 0, transition: { duration: REDUCED.out, ease: 'linear' } }
      : {
          opacity: 0,
          y: MOTION.lift * forward,
          transition: MOTION.answersOut,
        },
};

/**
 * Above the form, how far the form scrolls, in px, while the join lets go of
 * the person. From there on the person floats over the form, with a shadow.
 */
const LET_GO = 12;

/** The size of the person above the form once the form has scrolled. */
const PINNED_SCALE = 0.75;

/**
 * The shadow under the person floating over the form. The theme's shadow
 * colour is only a little darker than the interview's dark surfaces, and the
 * effect shadows spread it thinly: even the strongest of them,
 * `--effect-shadow-2xl`, barely darkens the form. A close shadow in the full
 * shadow colour under the person, with that effect shadow around it, shows
 * clearly. Both are drop shadows, rather than an elevation, which is a box
 * shadow, so they follow the shape of the people and of the connection
 * between them.
 */
const FLOATING_SHADOW =
  '[filter:drop-shadow(0_8px_16px_var(--shadow-color))_drop-shadow(var(--effect-shadow-2xl))]';

const HeaderChange = createContext<ChangeStyle | null>(null);

/** The change a pair header is part of, for it to time its parts by. */
export function useHeaderChange() {
  const change = useContext(HeaderChange);
  if (!change) {
    throw new Error('A pair header is shown only by JoinedSlides.');
  }
  return change;
}

type AnswersProps = {
  children: ReactNode;
  live: boolean;
  change: ChangeStyle;
  skip: boolean;
};

/**
 * One person's answers. They leave together; coming in, each question
 * follows the one before it.
 */
function Answers({ children, live, change, skip }: AnswersProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || skip) return undefined;
    const fields = [...root.querySelectorAll<HTMLElement>('[data-field-name]')];
    const questions = fields.filter(
      (field) =>
        !fields.some((other) => other !== field && other.contains(field)),
    );
    const targets = questions.length > 0 ? questions : [root];
    // Hidden before the first paint; the answers before them have only just
    // left.
    for (const target of targets) target.style.opacity = '0';
    if (change.reduced) {
      const controls = animate(
        targets,
        { opacity: [0, 1] },
        { duration: REDUCED.in, ease: 'linear' },
      );
      return () => controls.stop();
    }
    const { answersIn, answersOut, lift } = MOTION;
    // Counted from when these answers appear: with the form for the first
    // person, otherwise once the answers before have left.
    const start = change.first
      ? arrival(answersIn.delay, true)
      : answersIn.delay - answersOut.duration;
    const controls = animate(
      targets,
      { opacity: [0, 1], y: [lift * change.forward, 0] },
      {
        duration: answersIn.duration,
        ease: answersIn.ease,
        delay: (index) =>
          start + Math.min(index, answersIn.maxSteps) * answersIn.stagger,
      },
    );
    return () => controls.stop();
    // Once, as this person's answers arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, []);

  return (
    <motion.div
      ref={ref}
      custom={change}
      variants={answersVariants}
      initial={false}
      animate="rest"
      exit="leave"
      inert={!live}
    >
      {children}
    </motion.div>
  );
}

type JoinedSlidesProps = {
  /** The item shown. */
  index: number;
  /** Which way the last change went; null until there has been one. */
  direction: Direction | null;
  /**
   * `start` puts the header beside the form, on the reading-start side, while
   * there is room for it there with the form centred in the stage, and above
   * the form otherwise. `top` always puts it above.
   */
  placement: 'start' | 'top';
  /**
   * Who the items are about: one person each, or two people and the
   * connection between them. A pair stays in place from one item to the next
   * and changes part by part (see JoinedPair).
   */
  header: HeaderKind;
  /** Who the item is about. */
  renderHeader: (index: number) => ReactNode;
  /**
   * One person's answers, laid out without a frame of their own. `live` is
   * false until the answers may be answered.
   */
  renderAnswers: (
    index: number,
    scrollAreaRef: RefObject<HTMLElement | null>,
    live: boolean,
  ) => ReactNode;
  /** The person shown, first or changed to, can now be answered. */
  onSettled: () => void;
  /**
   * The answers shown ask nothing, because logic hides every question of
   * the form: the card and the join to it are left out, and the person is
   * shown alone. The answers are still rendered, so that they are saved.
   */
  empty?: boolean;
};

/**
 * A form asked of each item in turn (each person, or each connection between
 * two people) with who it is about joined to it. The card stays where it is
 * as the participant moves between items; only the header, the join and the
 * answers change.
 *
 * Beside the form, the header sits in the middle of the form's height (of
 * the stage's, while the form is too tall to fit); above it, in the middle
 * of its width. The header stays in view as the form scrolls. Above the
 * form, it moves up with the form until it reaches the top of the screen,
 * below the controls there, and stays there with a shadow while the form
 * scrolls under it. The first person grows into place where they will stay.
 * Each person after them arrives along the edge they join, from the
 * direction of the Next button, as the last one shrinks away where they
 * were; a pair changes part by part instead (see JoinedPair). Below,
 * "person" stands for the header, whether it shows one person or two.
 */
export default function JoinedSlides({
  index,
  direction,
  placement,
  header,
  renderHeader,
  renderAnswers,
  onSettled,
  empty = false,
}: JoinedSlidesProps) {
  const scrollAreaRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const { measured, fitsBeside, overflows, rtl, width, height } =
    useJoinedFrame(scrollAreaRef, pinRef, bodyRef, cardRef);
  const beside = placement === 'start' && fitsBeside;
  // Beside a form that scrolls, the person holds the middle of the stage
  // (within the form's height) rather than of the form.
  const holdMiddle = beside && overflows;
  const middle = `calc(50% - ${height / 2}px)`;

  const { skip, reduced } = useJoinedMotionMode();
  const change = changeStyle({ direction, beside, rtl, reduced });

  // The answers for a person can be given once they start to appear, the
  // first person's included.
  const [liveIndex, setLiveIndex] = useState<number | null>(
    skip || reduced ? index : null,
  );
  const live = liveIndex === index;
  const settled = useRef(onSettled);
  useLayoutEffect(() => {
    settled.current = onSettled;
  }, [onSettled]);

  // Joined to a person, or let go between people. The first person is
  // joined once they have arrived.
  const join = useJoinGrip(index, { header, skip, reduced, measured });

  useEffect(() => {
    if (skip || reduced) {
      settled.current();
      return undefined;
    }
    const { answersIn } = MOTION;
    const first = index;
    const timer = window.setTimeout(
      () => {
        setLiveIndex((known) => known ?? first);
        settled.current();
      },
      arrival(answersIn.delay, true) * 1000,
    );
    return () => {
      window.clearTimeout(timer);
    };
    // Once, as the form appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, []);

  const { scrollY } = useScroll({ container: scrollAreaRef });
  // Above the form the person shrinks as the form scrolls under them, and
  // the join, which would cover the questions, fades. Once it has gone the
  // person floats over the form, and a shadow separates them from it. With
  // reduced motion the person takes their smaller size at once as they start
  // to float, rather than shrinking as the form scrolls.
  const shrink = useTransform(scrollY, [0, 150], [1, PINNED_SCALE]);
  const joinFade = useTransform(scrollY, [0, LET_GO], [1, 0]);
  const [floating, setFloating] = useState(false);
  useMotionValueEvent(scrollY, 'change', (top) => setFloating(top >= LET_GO));
  const steppedScale = floating ? PINNED_SCALE : 1;
  const headerScale = beside ? 1 : reduced ? steppedScale : shrink;

  // The card follows its answers' height, except while moving between people:
  // then it holds the height it had and eases to the next person's, since
  // their questions can be worded for them and so run longer or shorter.
  const answersRef = useRef<HTMLDivElement>(null);
  const cardHeight = useMotionValue<number | 'auto'>('auto');
  const cardOverflow = useTransform(() =>
    cardHeight.get() === 'auto' ? 'visible' : 'clip',
  );

  const shown = useRef(index);
  useEffect(() => {
    if (shown.current === index) return undefined;
    shown.current = index;

    let changing = true;
    let resizing: (() => void) | undefined;
    let observer: ResizeObserver | undefined;
    // The next person can be answered once the change is over and the card
    // has finished resizing, when it goes back to following their answers.
    // Until then the card may be shorter than the answers, so the form is
    // not yet laid out as the participant will see it.
    let finished = false;
    const finishWhenStill = () => {
      if (finished || changing || resizing) return;
      finished = true;
      observer?.disconnect();
      cardHeight.set('auto');
      setLiveIndex(index);
      settled.current();
    };
    const answers = answersRef.current;
    if (answers && !skip && !reduced) {
      cardHeight.set(answers.offsetHeight);
      observer = new ResizeObserver(() => {
        const to = answers.offsetHeight;
        if (to === cardHeight.get()) return;
        resizing?.();
        resizing = animate(cardHeight, to, {
          ...MOTION.resize,
          onComplete: () => {
            resizing = undefined;
            finishWhenStill();
          },
        }).stop;
      });
      observer.observe(answers);
    }

    const finish = () => {
      changing = false;
      finishWhenStill();
    };
    // Cut short, when the motion setting changes or the form goes, the
    // change is settled at once: the effect that runs next sees this person
    // already shown and starts nothing that would settle it.
    const settleNow = () => {
      resizing?.();
      resizing = undefined;
      finish();
    };
    const viewport = scrollAreaRef.current;
    if (skip) {
      if (viewport) viewport.scrollTop = 0;
      const frame = requestAnimationFrame(finish);
      return () => {
        cancelAnimationFrame(frame);
        settleNow();
      };
    }

    const timers: number[] = [];
    const stops: (() => void)[] = [];
    if (reduced) {
      // Back to the top while nothing shows.
      timers.push(
        window.setTimeout(() => {
          if (viewport) viewport.scrollTop = 0;
        }, REDUCED.out * 1000),
      );
      timers.push(window.setTimeout(finish, REDUCED.out * 1000));
    } else {
      // The join lets go and takes hold on the same timeline (useJoinGrip).
      const { scrollToTop, answersIn } = MOTION;
      if (viewport && viewport.scrollTop > 0) {
        stops.push(
          animate(viewport.scrollTop, 0, {
            ...scrollToTop,
            onUpdate: (top) => {
              viewport.scrollTop = top;
            },
          }).stop,
        );
      }
      timers.push(window.setTimeout(finish, answersIn.delay * 1000));
    }
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      for (const stop of stops) stop();
      settleNow();
      cardHeight.set('auto');
    };
  }, [index, skip, reduced, cardHeight]);

  return (
    <ScrollArea
      ref={scrollAreaRef}
      className="size-full"
      // A question scrolled into view stops clear of the controls that float
      // over the stage. The space above and below the form is the body's
      // padding rather than the viewport's, so the person above the form can
      // stick to the top of the viewport itself.
      viewportClassName="flex flex-col items-center size-full px-4 py-0 scroll-pt-(--interview-top-row) scroll-pb-(--interview-bottom-row)"
    >
      <div
        ref={bodyRef}
        className={cx(
          // The column gap is the space between the person and the form
          // beside it. It is set in both layouts (in a column it has no
          // effect) so that useJoinedFrame measures the same gap in either.
          'my-auto w-full gap-x-3',
          // The form stops clear of the controls that float over the stage
          // at its end. The padding is the same above and below, so a form
          // that fits is centred on the screen.
          'py-(--interview-bottom-row)',
          // Beside the form, the outer columns share the leftover width, so
          // the form stays centred with the person against its start edge.
          // The person is beside the form only while they fit in that share
          // (see useJoinedFrame), so the form never moves off centre.
          beside
            ? 'grid grid-cols-[1fr_minmax(auto,42rem)_1fr]'
            : 'flex flex-col items-center gap-y-2',
        )}
      >
        {/* Above the form, this column sticks to the top of the scroll area,
            below the controls that float over it (the top row's height
            includes the space below them). It is the form's previous
            sibling, where QuestionFlow looks for a stuck header that a
            question must not be brought in under. Beside the form it runs
            the form's height and the person sticks within it, so it is not
            taken for a header above the questions. */}
        <div
          className={cx(
            'pointer-events-none',
            beside
              ? 'flex flex-col justify-center self-stretch justify-self-end py-7'
              : 'tablet-portrait:min-w-lg sticky top-[max(var(--interview-top-row,0px),--spacing(4))] z-10 flex w-full max-w-2xl justify-center',
          )}
        >
          <JoinedHeader
            ref={pinRef}
            join={join}
            measured={measured}
            width={width}
            height={height}
            rtl={rtl}
            beside={beside}
            className={cx(
              holdMiddle && 'sticky',
              !beside && 'transition-[filter]',
              !beside && floating && FLOATING_SHADOW,
            )}
            style={{
              scale: headerScale,
              top: holdMiddle ? middle : undefined,
              bottom: holdMiddle ? middle : undefined,
            }}
            // With no card to join, the join is left out and the person is
            // shown alone.
            joinOpacity={empty ? 0 : beside ? 1 : joinFade}
          >
            {header === 'pair' ? (
              <HeaderChange.Provider value={change}>
                <div className="pointer-events-auto relative flex items-center justify-center [grid-area:1/1]">
                  {renderHeader(index)}
                </div>
              </HeaderChange.Provider>
            ) : (
              <AnimatePresence custom={change}>
                <JoinedPerson key={index} change={change}>
                  {renderHeader(index)}
                </JoinedPerson>
              </AnimatePresence>
            )}
          </JoinedHeader>
        </div>
        <Surface
          ref={cardRef}
          noContainer
          className="tablet-portrait:min-w-lg w-full max-w-2xl shrink-0"
          hidden={empty}
          spacing="lg"
          shadow="lg"
        >
          <motion.div style={{ height: cardHeight, overflow: cardOverflow }}>
            <div ref={answersRef}>
              <AnimatePresence mode="wait" initial={false} custom={change}>
                <Answers key={index} live={live} change={change} skip={skip}>
                  {renderAnswers(index, scrollAreaRef, live)}
                </Answers>
              </AnimatePresence>
            </div>
          </motion.div>
        </Surface>
      </div>
    </ScrollArea>
  );
}
