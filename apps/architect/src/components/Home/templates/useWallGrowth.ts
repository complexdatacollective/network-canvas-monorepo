import { animate, type AnimationPlaybackControls } from 'motion/react';
import { type RefObject, useCallback, useEffect, useRef } from 'react';

import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

/** Where a sheet of paper lies in the wall, from the wall's start edge. */
type PaperBox = { start: number; top: number; width: number; height: number };

const cardsOf = (wall: HTMLElement) =>
  Array.from(wall.children).filter((card) => card instanceof HTMLElement);

/** The text of a card: that of the closed card, and that of the open one. */
const textsOf = (card: HTMLElement) =>
  card.querySelectorAll<HTMLElement>('[data-card-text]');

/** Lets a text take the size that its card gives it. */
const release = (text: HTMLElement) => {
  for (const property of ['width', 'height', '--over-x', '--over-y']) {
    text.style.removeProperty(property);
  }
};

const paperBox = (
  wall: HTMLElement,
  card: HTMLElement,
): PaperBox | undefined => {
  const paper = card.querySelector('[data-paper]')?.getBoundingClientRect();
  if (!paper) return undefined;
  // Measured from the card, whose own offset has no transforms in it.
  const home = card.getBoundingClientRect();
  return {
    start:
      getComputedStyle(wall).direction === 'rtl'
        ? wall.offsetWidth -
          card.offsetLeft -
          card.offsetWidth +
          home.right -
          paper.right
        : card.offsetLeft + paper.left - home.left,
    top: card.offsetTop + paper.top - home.top,
    width: paper.width,
    height: paper.height,
  };
};

const rememberPapers = (wall: HTMLElement) => {
  const boxes = new Map<HTMLElement, PaperBox>();
  for (const card of cardsOf(wall)) {
    const box = paperBox(wall, card);
    if (box) boxes.set(card, box);
    // The text that leaves keeps its lines while the card changes its size.
    for (const text of textsOf(card)) {
      const { offsetWidth, offsetHeight } = text;
      text.style.width = `${offsetWidth}px`;
      text.style.height = `${offsetHeight}px`;
    }
  }
  return boxes;
};

const DISTANCES = ['--from-start', '--from-end', '--from-top', '--from-bottom'];

const settle = (wall: HTMLElement) => {
  wall.style.removeProperty('--grow');
  for (const card of cardsOf(wall)) {
    delete card.dataset.growing;
    for (const side of DISTANCES) card.style.removeProperty(side);
  }
};

const growFrom = (wall: HTMLElement, boxes: Map<HTMLElement, PaperBox>) => {
  // First of all, because the height of a card depends on its text.
  for (const card of cardsOf(wall)) {
    for (const text of textsOf(card)) if (!text.inert) release(text);
  }
  let grows = false;
  for (const [card, from] of boxes) {
    const to = paperBox(wall, card);
    if (!to) continue;
    for (const text of textsOf(card)) {
      if (!text.inert) continue;
      const { offsetWidth, offsetHeight } = text;
      text.style.setProperty('--over-x', `${offsetWidth - to.width}px`);
      text.style.setProperty('--over-y', `${offsetHeight - to.height}px`);
    }
    const start = from.start - to.start;
    const top = from.top - to.top;
    const distances = [
      start,
      to.width - from.width - start,
      top,
      to.height - from.height - top,
    ];
    if (distances.every((distance) => Math.abs(distance) < 1)) continue;
    grows = true;
    // A card that closes stays on top of the others until it is in its place.
    card.dataset.growing = Array.from(textsOf(card)).some(
      (text) => text.inert && 'openText' in text.dataset,
    )
      ? 'closing'
      : '';
    for (const [index, side] of DISTANCES.entries()) {
      card.style.setProperty(side, `${distances[index]}px`);
    }
  }
  const finish = () => {
    settle(wall);
    // The text of a closed card stays in it, unseen, while the card is open.
    for (const card of cardsOf(wall)) {
      for (const text of textsOf(card)) {
        if (!('openText' in text.dataset)) release(text);
      }
    }
  };
  if (!grows) {
    finish();
    return null;
  }

  wall.style.setProperty('--grow', '1');
  return animate(1, 0, {
    ...springs.settle,
    onUpdate: (left) => wall.style.setProperty('--grow', String(left)),
    onComplete: finish,
  });
};

/**
 * Moves the sheets of paper from where they were to where a change of the open
 * card puts them. The size and the place of the paper change, not its scale, so
 * that neither its corners nor its artwork are stretched.
 *
 * Call `remember` immediately before the change, and `grow` in a layout effect
 * after it. What is left of the way is `--grow`, from 1 to 0, times the
 * distance that each side of the paper has to go (`paper-box` in
 * `cut-paper.css`).
 */
export const useWallGrowth = (wallRef: RefObject<HTMLElement | null>) => {
  const reduceMotion = usePrefersReducedMotion();
  const remembered = useRef<Map<HTMLElement, PaperBox>>(null);
  const growth = useRef<AnimationPlaybackControls>(null);

  useEffect(() => () => growth.current?.stop(), []);

  const remember = useCallback(() => {
    if (!wallRef.current || reduceMotion) return;
    remembered.current = rememberPapers(wallRef.current);
  }, [reduceMotion, wallRef]);

  const grow = useCallback(() => {
    const wall = wallRef.current;
    const boxes = remembered.current;
    if (!wall || !boxes) return;
    remembered.current = null;
    growth.current?.stop();
    settle(wall);
    growth.current = growFrom(wall, boxes);
  }, [wallRef]);

  return { remember, grow };
};
