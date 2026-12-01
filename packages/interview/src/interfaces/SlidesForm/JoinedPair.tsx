'use client';

import { AnimatePresence, motion, type Variants } from 'motion/react';
import { type ReactNode, useState } from 'react';

import {
  type ChangeStyle,
  FIRST_ARRIVAL,
  MOTION,
  REDUCED,
} from '../../components/Joined/motion';
import { useHeaderChange } from './JoinedSlides';

type Part = {
  /** Stays the same while the part is shown, from one pair to the next. */
  id: string;
  content: ReactNode;
};

type PartStyle = ChangeStyle & {
  /** How many of the people arriving come in before this one. */
  step: number;
};

/**
 * One person in the pair. Both people in the first pair grow into place at the
 * same time, as the first person does (see FIRST_ARRIVAL): this reverses how
 * they leave. Each person who arrives after them drops in from above,
 * `MOTION.pair.step` after the person before them.
 */
export const pairPersonVariants: Variants = {
  enter: ({ first, reduced }: PartStyle) => {
    if (reduced) return { opacity: 0 };
    if (first) return FIRST_ARRIVAL.enter;
    return { y: -MOTION.shift, scale: MOTION.personScale, opacity: 0 };
  },
  rest: ({ first, reduced, step }: PartStyle) => {
    if (reduced) {
      return {
        opacity: 1,
        transition: {
          delay: first ? 0 : REDUCED.out,
          duration: REDUCED.in,
          ease: 'linear',
        },
      };
    }
    if (first) return FIRST_ARRIVAL.rest;
    const delay = MOTION.personIn.delay + step * MOTION.pair.step;
    return {
      y: 0,
      scale: 1,
      opacity: 1,
      transition: {
        delay,
        type: 'spring',
        stiffness: MOTION.personIn.stiffness,
        damping: MOTION.personIn.damping,
        opacity: { delay, ...MOTION.personIn.fade },
      },
    };
  },
  leave: ({ reduced }: ChangeStyle) => {
    if (reduced) {
      return {
        opacity: 0,
        transition: { duration: REDUCED.out, ease: 'linear' },
      };
    }
    const { scale, ...transition } = MOTION.personOut;
    return { scale, opacity: 0, transition };
  },
};

/**
 * Drawn from the first person to the second, and taken back the same way. In
 * the first pair it is drawn once both people have grown into place.
 */
export const connectionVariants: Variants = {
  enter: ({ reduced }: ChangeStyle) =>
    reduced ? { opacity: 0 } : { scaleX: 0 },
  rest: ({ first, reduced }: ChangeStyle) => {
    if (reduced) {
      return {
        opacity: 1,
        transition: {
          delay: first ? 0 : REDUCED.out,
          duration: REDUCED.in,
          ease: 'linear',
        },
      };
    }
    const { delay, ...transition } = MOTION.pair.connect;
    return {
      scaleX: 1,
      transition: { delay: first ? FIRST_ARRIVAL.end : delay, ...transition },
    };
  },
  leave: ({ reduced }: ChangeStyle) =>
    reduced
      ? { opacity: 0, transition: { duration: REDUCED.out, ease: 'linear' } }
      : { scaleX: 0, transition: MOTION.pair.connectionOut },
};

type JoinedPairProps = {
  from: Part | null;
  to: Part | null;
  /** Between the two people, under the edge of each. */
  connection: Part;
};

type Shown = {
  /** Who is shown, as `<place>:<id>`, from the start of the row. */
  now: (string | null)[];
  /** Who was shown before them. */
  before: (string | null)[];
  /** The element key of each person shown, by their id. */
  keys: Record<string, string>;
  /** Whether the last change had the same two people swap places. */
  swapped: boolean;
  /** How many times the people shown have changed, to make keys unique. */
  changes: number;
};

const placedIds = (people: (Part | null)[]) =>
  people.map((person, place) => (person ? `${place}:${person.id}` : null));

/** Whether the same two people are shown, each in the other's place. */
const isSwap = (before: (string | null)[], now: (Part | null)[]) => {
  const [first, second] = now;
  return (
    !!first &&
    !!second &&
    first.id !== second.id &&
    before[0] === `0:${second.id}` &&
    before[1] === `1:${first.id}`
  );
};

/**
 * The header of a JoinedSlides form about connections: two people and the
 * connection between them, in reading order. Each part comes and goes on its
 * own, so a person in the same place in one pair and the next stays while the
 * rest of the pair changes around them. A person who changes place leaves and
 * arrives like anyone else: moving across, they would seem to be the other
 * person taking their place. The exception is the same two people swapping
 * places, as the two connections of a reciprocal pair have them: they are
 * still who they were, so each moves across into the other's place while the
 * connection, which is another edge, is taken back and drawn again.
 */
export default function JoinedPair({ from, to, connection }: JoinedPairProps) {
  const change = useHeaderChange();
  const people = [from, to];
  const ids = placedIds(people);
  const [shown, setShown] = useState<Shown>(() => ({
    now: ids,
    before: [],
    swapped: false,
    changes: 0,
    keys: Object.fromEntries(
      people.flatMap((person, place) =>
        person ? [[person.id, `${place}:${person.id}`]] : [],
      ),
    ),
  }));
  if (shown.now.join(' ') !== ids.join(' ')) {
    const changes = shown.changes + 1;
    const swapped = isSwap(shown.now, people);
    const keyOf = (person: Part, place: number) => {
      const kept = shown.keys[person.id];
      const stays = swapped || shown.now[place] === ids[place];
      return stays && kept ? kept : `${place}:${person.id}:${changes}`;
    };
    setShown({
      now: ids,
      before: shown.now,
      swapped,
      changes,
      keys: Object.fromEntries(
        people.flatMap((person, place) =>
          person ? [[person.id, keyOf(person, place)]] : [],
        ),
      ),
    });
  }
  const arriving = shown.swapped
    ? []
    : ids.filter((id) => id !== null && !shown.before.includes(id));

  const person = (part: Part, place: number) => {
    const id = `${place}:${part.id}`;
    return (
      <motion.div
        key={shown.keys[part.id] ?? id}
        // Above the connection, which reaches under their edge.
        className="relative z-1"
        layout={shown.swapped && !change.reduced ? 'position' : false}
        custom={{ ...change, step: Math.max(0, arriving.indexOf(id)) }}
        variants={pairPersonVariants}
        initial="enter"
        animate="rest"
        exit="leave"
      >
        {part.content}
      </motion.div>
    );
  };

  return (
    // Those leaving are taken out of the row, so those arriving take their
    // place in it as they go.
    <div className="relative flex items-center">
      <AnimatePresence mode="popLayout" custom={change}>
        {from && person(from, 0)}
        <motion.div
          key={connection.id}
          className="ltr:origin-left rtl:origin-right"
          custom={change}
          variants={connectionVariants}
          initial="enter"
          animate="rest"
          exit="leave"
        >
          {connection.content}
        </motion.div>
        {to && person(to, 1)}
      </AnimatePresence>
    </div>
  );
}
