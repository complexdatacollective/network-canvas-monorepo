import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { useSectionElementIds } from './sectionElements.ts';

/**
 * The section whose content is under the column headings: the last one that
 * starts at or above them, or the first while none does.
 */
const sectionBeingRead = (
  keys: readonly string[],
  heading: HTMLElement,
  sectionElementId: (sectionKey: string) => string,
): string | undefined => {
  // Some tolerance, because a scroll position is rounded.
  const line = heading.getBoundingClientRect().bottom + 2;
  return (
    keys.findLast((key) => {
      const section = document.getElementById(sectionElementId(key));
      return section !== null && section.getBoundingClientRect().top <= line;
    }) ?? keys[0]
  );
};

const RESEARCHER_INPUT = [
  'wheel',
  'touchmove',
  'pointerdown',
  'keydown',
] as const;

/**
 * Which section of the Codebook page is under the column headings
 * (`reading`), kept up to date as the page scrolls; which one to mark as the
 * current one (`current`); and the way to say that the researcher chose one.
 * The two sections differ only after a choice.
 *
 * `headingRef` is a heading's cell: a sticky cell moves within its row, which
 * scrolls away. A chosen section stays the current one until they scroll again: the last
 * sections can be too short for the page to scroll them up to the headings,
 * and a section above the chosen one would otherwise be marked instead.
 */
export const useCurrentSection = (
  keys: readonly string[],
  headingRef: RefObject<HTMLElement | null>,
): Readonly<{
  reading: string | undefined;
  current: string | undefined;
  choose: (key: string) => void;
}> => {
  const { sectionElementId } = useSectionElementIds();
  const [reading, setReading] = useState(keys[0]);
  const [current, setCurrent] = useState(keys[0]);
  const chosen = useRef<string | undefined>(undefined);
  const keysRef = useRef(keys);
  useLayoutEffect(() => {
    keysRef.current = keys;
  });

  // Asked again when a section appears or goes.
  const sections = keys.join('\n');
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const heading = headingRef.current;
      if (!heading) return;
      const listed = keysRef.current;
      const read = sectionBeingRead(listed, heading, sectionElementId);
      setReading(read);
      setCurrent(
        chosen.current !== undefined && listed.includes(chosen.current)
          ? chosen.current
          : read,
      );
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };
    // The page scrolls in an element of the layout, and a scroll event does
    // not bubble, so it is caught on its way down.
    const onScroll = (event: Event) => {
      if (
        event.target instanceof Node &&
        headingRef.current &&
        event.target.contains(headingRef.current)
      ) {
        schedule();
      }
    };
    // What the researcher does next may scroll the page; only a scroll then
    // changes the marked section.
    const release = () => {
      chosen.current = undefined;
    };

    schedule();
    document.addEventListener('scroll', onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', schedule);
    for (const type of RESEARCHER_INPUT) {
      document.addEventListener(type, release, {
        capture: true,
        passive: true,
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', schedule);
      for (const type of RESEARCHER_INPUT) {
        document.removeEventListener(type, release, { capture: true });
      }
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `sections` is the trigger to measure again; the list is read through a ref
  }, [headingRef, sectionElementId, sections]);

  const choose = useCallback((key: string) => {
    chosen.current = key;
    setCurrent(key);
  }, []);

  return { reading, current, choose };
};
