'use client';

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

import { besideClearance } from './JoinedHeader';

export type JoinedFrame = {
  /**
   * The stage has been measured. Until it has, the rest is a guess: nobody
   * should be shown or start to arrive, since which edge they join, and so
   * which way they arrive from, is not yet known.
   */
  measured: boolean;
  /**
   * There is room for the header beside its card while the card is centred
   * in the stage: the space on each side of the card, inside the stage's
   * padding, is at least as wide as the header, the gap between it and the
   * card, and the join's disc beyond the header's other side.
   */
  fitsBeside: boolean;
  /** The stage's content is taller than the stage, so it scrolls. */
  overflows: boolean;
  rtl: boolean;
  /** The header's width and height, in px. */
  width: number;
  height: number;
};

/** A computed length in px; one that is not set (`normal`, or empty) is 0. */
const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * Measures the stage that a header and its card are laid out in, so the
 * layout and the direction people move in follow the same reading of it. A
 * header that can sit beside its card (the per-person form) sits beside it
 * while there is room for it there with the card centred in the stage
 * (`fitsBeside`), and above it otherwise. A header that is always above its
 * card (the census and the per-connection form) does not read `fitsBeside`.
 * `bodyRef` is the content of a stage that scrolls; a stage that never
 * scrolls leaves it out. `cardRef` is the card that the header can sit
 * beside; without it, the header never fits beside a card. The card's
 * container sets the gap between the header and the card as its
 * `column-gap`, in both layouts.
 */
export function useJoinedFrame(
  stageRef: RefObject<HTMLElement | null>,
  pinRef: RefObject<HTMLElement | null>,
  bodyRef?: RefObject<HTMLElement | null>,
  cardRef?: RefObject<HTMLElement | null>,
) {
  const [frame, setFrame] = useState<JoinedFrame>({
    measured: false,
    fitsBeside: true,
    overflows: false,
    rtl: false,
    width: 0,
    height: 0,
  });
  const measureNow = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const body = bodyRef?.current;
    const card = cardRef?.current;
    const pin = pinRef.current;
    if (!stage || !pin || (bodyRef && !body) || (cardRef && !card)) {
      return undefined;
    }
    const measure = () => {
      const style = getComputedStyle(stage);
      const width = pin.offsetWidth;
      // Null while the header is empty: the last answer stands until it has
      // a width.
      let fits: boolean | null = false;
      if (card && width === 0) {
        fits = null;
      } else if (card) {
        const inside =
          stage.clientWidth -
          px(style.paddingInlineStart) -
          px(style.paddingInlineEnd);
        // The gap between the header and the card is the column gap of the
        // card's container, which grows with the text size.
        const gap = card.parentElement
          ? px(getComputedStyle(card.parentElement).columnGap)
          : 0;
        fits = (inside - card.offsetWidth) / 2 >= besideClearance(width, gap);
      }
      const reading = {
        measured: true,
        overflows: stage.scrollHeight > stage.clientHeight + 1,
        rtl: style.direction === 'rtl',
        width,
        height: pin.offsetHeight,
      };
      setFrame((known) => {
        const next = { ...reading, fitsBeside: fits ?? known.fitsBeside };
        return known.measured &&
          known.fitsBeside === next.fitsBeside &&
          known.overflows === next.overflows &&
          known.rtl === next.rtl &&
          known.width === next.width &&
          known.height === next.height
          ? known
          : next;
      });
    };
    measure();
    measureNow.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    if (body) observer.observe(body);
    // The card's width follows the text size, and the stage's does not.
    if (card) observer.observe(card);
    observer.observe(pin);
    return () => {
      measureNow.current = null;
      observer.disconnect();
    };
  }, [stageRef, bodyRef, cardRef, pinRef]);

  // Nobody is shown in the header until the stage has been measured, so the
  // header has no width until then. It is measured again as soon as someone
  // is shown, before that is painted, so the first person is never drawn
  // beside a card that they do not fit beside.
  const { measured } = frame;
  useLayoutEffect(() => {
    if (measured) measureNow.current?.();
  }, [measured]);
  return frame;
}
