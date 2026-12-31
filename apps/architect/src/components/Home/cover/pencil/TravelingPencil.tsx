import { type RefObject, useEffect, useRef } from 'react';

import { usePageActive } from '@codaco/fresco-ui/pageActivity';

import {
  drawStroke,
  onLanguageChange,
  onPixelRatioChange,
  onThemeChange,
  pencilBox,
  pixelRatio,
  readPencils,
} from './ink';
import { findIn, lookAt } from './room';
import { createStyles, planSketch, type Sketch } from './sketches';
import { type Point, seeded } from './strokes';

/** How many drawings there are at the same time, if there is room for them. */
const COUNT = 5;
/** Seconds: before the first drawing, and between the first ones. */
const [ARRIVAL, BETWEEN] = [1.2, 1.7];
/** Seconds: for which a complete drawing stays, and until it has gone. */
const [STAYS, FADES] = [7, 1.4];
/** How many drawings are tried, and in how many sizes, until one has room. */
const [TRIES, SIZES] = [4, 6];
/** Every second frame is enough for a drawing. */
const FRAME = 1000 / 34;

type Place = {
  sketch: Sketch;
  /** Seconds after the page has arrived. */
  start: number;
  /** What has been drawn, which is only added to. */
  sheet: OffscreenCanvas;
  drawnTo: number;
};

type TravelingPencilProps = {
  /** The picture, on which nothing is drawn. */
  picture: RefObject<HTMLElement | null>;
  /**
   * `moving`: one drawing follows another. `paused`: as it is, or complete
   * drawings if the pencil has not moved yet. `still`: only complete drawings.
   */
  state: 'moving' | 'paused' | 'still';
};

const at = (points: readonly Point[], part: number): Point =>
  points[Math.round(Math.min(1, part) * (points.length - 1))] ?? [0, 0];

/**
 * A colored pencil that draws small networks on the empty parts of the page, one
 * after another. A drawing stays for a while, and makes room for the next one.
 * While the researcher works in another window, the pencil rests, and goes on
 * from there afterwards.
 */
const TravelingPencil = ({ picture, state }: TravelingPencilProps) => {
  const layer = useRef<HTMLCanvasElement>(null);
  const isActive = usePageActive();
  const latest = useRef({ state, isActive });
  const update = useRef<() => void>(undefined);
  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- tells the animation on the canvas, which runs outside React, that it has to move, rest or be complete
  useEffect(() => {
    latest.current = { state, isActive };
    update.current?.();
  }, [state, isActive]);

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- draws on a canvas frame by frame, and follows the size, the language, the theme and the pixel ratio of the page
  useEffect(() => {
    const canvas = layer.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || typeof OffscreenCanvas === 'undefined') {
      return undefined;
    }

    let frame = 0;
    let time = 0;
    let before = 0;
    let scale = 1;
    let pencils = readPencils(canvas.parentElement ?? canvas);
    // A pattern can be used on every canvas.
    let ink = pencilBox(ctx, scale);
    /** One for each drawing, or the time at which to look for room again. */
    let places: (Place | number)[] = [];
    // The still drawings are the same on each visit.
    const random = seeded(
      latest.current.state === 'moving' ? Math.floor(Math.random() * 1e6) : 4,
    );
    const nextStyle = createStyles(random);

    const measure = () => {
      scale = pixelRatio();
      canvas.width = Math.round(canvas.offsetWidth * scale);
      canvas.height = Math.round(canvas.offsetHeight * scale);
      ink = pencilBox(ctx, scale);
      pencils = readPencils(canvas.parentElement ?? canvas);
    };

    const plan = (start: number): Place | null => {
      let style = nextStyle();
      // As in `paper-squares`.
      const square = Math.min(30, Math.max(18, window.innerWidth * 0.017));
      const page = canvas.getBoundingClientRect();
      const taken = lookAt(canvas, picture.current);
      const others = places.flatMap((place) =>
        typeof place === 'number' ? [] : [place.sketch.box],
      );
      const findPlace = findIn(
        { ...taken, boxes: [...taken.boxes, ...others] },
        { square, x: page.x, y: page.y },
        random,
      );
      for (let count = 0; count < TRIES * SIZES; count += 1) {
        if (count > 0 && count % SIZES === 0) style = nextStyle();
        const smaller = 1 - 0.1 * (count % SIZES);
        const sketch = planSketch(
          {
            ...style,
            spread: style.spread * smaller,
            nodeSize: Math.max(5, style.nodeSize * smaller),
          },
          square,
          findPlace,
          random,
        );
        if (sketch) {
          const { width, height } = sketch.box;
          return {
            sketch,
            start,
            drawnTo: 0,
            sheet: new OffscreenCanvas(
              Math.ceil(width * scale),
              Math.ceil(height * scale),
            ),
          };
        }
      }
      return null;
    };

    /** Adds what the pencil has drawn since the last time. */
    const drawUpTo = (place: Place, age: number) => {
      const { sketch, sheet, drawnTo } = place;
      const pen = sheet.getContext('2d');
      if (!pen || age <= drawnTo) return;
      const { x, y } = sketch.box;
      pen.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
      for (const mark of sketch.marks) {
        const { start, duration } = mark;
        if (start >= age || start + duration <= drawnTo) continue;
        const part = (now: number) =>
          Math.min(1, Math.max(0, (now - start) / duration));
        drawStroke(
          pen,
          ink,
          { ...mark, color: pencils(mark.color) },
          part(drawnTo),
          part(age),
        );
      }
      place.drawnTo = age;
    };

    const show = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const place of places) {
        if (typeof place === 'number') continue;
        const { sketch, start, sheet } = place;
        const age = time - start;
        drawUpTo(place, Math.min(age, sketch.ends));
        const fading = Math.max(0, (age - sketch.ends - STAYS) / FADES);
        ctx.globalAlpha = Math.max(0, 1 - fading);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(
          sheet,
          Math.round(sketch.box.x * scale),
          Math.round(sketch.box.y * scale),
        );
        const move = sketch.moves.findLast((way) => age >= way.start);
        const tip = sketch.tips[Math.floor(age * 8) % sketch.tips.length];
        if (move && tip && age < sketch.ends - 0.35) {
          const [x, y] = at(move.points, (age - move.start) / move.duration);
          ctx.setTransform(scale, 0, 0, scale, x * scale, y * scale);
          drawStroke(ctx, ink, {
            ...tip,
            color: pencils(tip.color),
          });
        }
      }
      ctx.globalAlpha = 1;
    };

    const step = () => {
      places = places.map((place, index) => {
        if (typeof place === 'number') {
          return time < place ? place : (plan(time) ?? time + 2 + index * 0.3);
        }
        const isGone = time > place.start + place.sketch.ends + STAYS + FADES;
        return isGone ? time + 0.3 + random() * 1.5 : place;
      });
    };

    const complete = () => {
      places = [];
      time = 0;
      for (let count = 0; count < COUNT; count += 1) {
        const place = plan(-1000);
        if (!place) {
          // There may be room for it later.
          places.push(2 + count * 0.3);
          continue;
        }
        // If the pencil moves later, they do not all leave at the same time.
        const age = place.sketch.ends + (count / COUNT) * STAYS;
        places.push({ ...place, start: -age });
      }
      show();
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - before < FRAME) return;
      const passed = before === 0 ? 0 : Math.min(0.1, (now - before) / 1000);
      before = now;
      // Nothing moves behind an open dialog, or on a page that leaves.
      if (canvas.closest('[inert]')) return;
      time += passed;
      step();
      show();
    };

    const begin = () => {
      places = Array.from(
        { length: COUNT },
        (_, index) => ARRIVAL + index * BETWEEN,
      );
      time = 0;
    };

    let later: ReturnType<typeof setTimeout> | undefined;
    /** Once what is on the page has arrived in its place. */
    const completeLater = () => {
      later = setTimeout(() => {
        complete();
        canvas.animate([{ opacity: 0 }, { opacity: 1 }], 400);
      }, ARRIVAL * 1000);
    };
    /** Follows a change of the state, or of what is on the page. */
    const follow = (isNew: boolean) => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      before = 0;
      const { state: now, isActive: isSeen } = latest.current;
      if (now === 'moving') {
        if (places.length === 0) begin();
        // Without frames, the first of new drawings would not come.
        else if (isNew) (isSeen ? begin : complete)();
        if (isSeen) frame = requestAnimationFrame(tick);
      } else if (isNew || now === 'still') complete();
      else if (places.every((place) => typeof place === 'number')) {
        completeLater();
      }
    };
    measure();
    if (latest.current.state === 'paused') completeLater();
    else follow(true);
    update.current = () => follow(false);

    const startAgain = () => {
      clearTimeout(later);
      later = setTimeout(() => {
        measure();
        follow(true);
      }, 150);
    };
    const sizeOf = () =>
      [canvas, picture.current]
        .map((element) => `${element?.offsetWidth} ${element?.offsetHeight}`)
        .join();
    let size = sizeOf();
    const sizes = new ResizeObserver(() => {
      if (sizeOf() === size) return;
      size = sizeOf();
      startAgain();
    });
    sizes.observe(canvas);
    // It grows after the window has.
    if (picture.current) sizes.observe(picture.current);
    const stopFollowingLanguage = onLanguageChange(startAgain);
    const stopFollowingPixels = onPixelRatioChange(startAgain);
    const stopFollowingTheme = onThemeChange(() => {
      pencils = readPencils(canvas.parentElement ?? canvas);
      for (const place of places) {
        if (typeof place === 'number') continue;
        place.sheet = new OffscreenCanvas(
          place.sheet.width,
          place.sheet.height,
        );
        place.drawnTo = 0;
      }
      show();
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      sizes.disconnect();
      stopFollowingTheme();
      stopFollowingLanguage();
      stopFollowingPixels();
      update.current = undefined;
    };
  }, [picture]);

  return <canvas ref={layer} className="absolute inset-0 size-full" />;
};

export default TravelingPencil;
