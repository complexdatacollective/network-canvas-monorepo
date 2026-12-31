import { type CSSProperties, type Ref, useEffect, useRef } from 'react';

import { useShouldSkipAnimations } from '@codaco/fresco-ui/hooks/useSafeAnimate';

import { coversAt, linesOf, type TimedStroke } from './pencil/compassLines';
import { type Level, LEVELS, type Shape, SPACE } from './pencil/compassShapes';
import {
  drawStroke,
  onPixelRatioChange,
  onThemeChange,
  pencilBox,
  pixelRatio,
  readPencils,
} from './pencil/ink';
import { arc, type Point, type Random, seeded } from './pencil/strokes';

/** Seconds before the first line: the last page leaves first. */
const ARRIVAL = 0.25;

const outlines = new Map<Shape, Path2D>();
const outlineAsPath = (shape: Shape) => {
  const known = outlines.get(shape);
  if (known) return known;
  const path = new Path2D(shape.d);
  if (shape.circle) path.arc(...shape.circle, 0, Math.PI * 2);
  outlines.set(shape, path);
  return path;
};

const outlineOf = ({ d, circle }: Shape, random: Random): Point[] => {
  // A circle is drawn a little further than once round.
  if (circle) {
    const [x, y, r] = circle;
    return arc([x, y], r, random() * 6, 6.5 + random() * 0.5, 4);
  }
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  const length = path.getTotalLength();
  const count = Math.max(12, Math.round(length / 6));
  const first = random();
  return Array.from({ length: count + 3 }, (_, index) => {
    const along = ((index / count + first) % 1) * length;
    const { x, y } = path.getPointAtLength(along);
    return [x, y];
  });
};

/** The strokes of a level, which are the same each time. */
const known = new Map<Level, TimedStroke[]>();
const strokesOf = (level: Level, ctx: CanvasRenderingContext2D) => {
  const made =
    known.get(level) ??
    linesOf(
      level,
      {
        outlineOf,
        isOn: (shape, [x, y]) => {
          // The place is not one on the canvas, but one in the drawing.
          ctx.save();
          ctx.resetTransform();
          const isOn = ctx.isPointInPath(outlineAsPath(shape), x, y, 'evenodd');
          ctx.restore();
          return isOn;
        },
      },
      seeded(LEVELS.indexOf(level) + 1),
    );
  known.set(level, made);
  return made;
};

type LevelStyle = CSSProperties & { '--z': number };

/**
 * The picture of the start screen: a pair of compasses, as in Architect's own
 * icon, draws the circles of a sociogram around one person. It is a drawing in
 * pencil, which is drawn when the page arrives. Each level is on a canvas of its
 * own, and the levels lie far apart, so that the drawing has depth when the
 * cursor moves over the page.
 */
const Compasses = ({ ref }: { ref?: Ref<HTMLDivElement> }) => {
  const levels = useRef<(HTMLCanvasElement | null)[]>([]);
  const isStill = useShouldSkipAnimations();

  useEffect(() => {
    let frame = 0;
    let later: ReturnType<typeof setTimeout> | undefined;

    const render = (isDrawn: boolean) => {
      cancelAnimationFrame(frame);
      const sheets = LEVELS.flatMap((level, index) => {
        const canvas = levels.current[index];
        const ctx = canvas?.getContext('2d');
        if (!canvas?.parentElement || !ctx || canvas.offsetWidth === 0) {
          return [];
        }
        const { box } = level;
        const strokes = strokesOf(level, ctx);
        const scale = (canvas.offsetWidth / box.width) * pixelRatio();
        canvas.width = Math.round(box.width * scale);
        canvas.height = Math.round(box.height * scale);
        ctx.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
        const pencils = readPencils(canvas.parentElement);
        return [
          {
            ctx,
            level,
            pencils,
            strokes: strokes.map((stroke) => ({
              ...stroke,
              color: pencils(stroke.color),
            })),
            ink: pencilBox(ctx, scale),
          },
        ];
      });

      /** Draws what belongs between two times, and says whether it was all. */
      const draw = (from: number, to: number) => {
        let isDone = true;
        for (const { ctx, level, pencils, strokes, ink } of sheets) {
          const covers = coversAt(level);
          if (covers > from && covers <= to) {
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = pencils('paper');
            for (const shape of level.shapes) {
              ctx.fill(outlineAsPath(shape), 'evenodd');
            }
            ctx.globalCompositeOperation = 'source-over';
          }
          for (const stroke of strokes) {
            const { start, duration } = stroke;
            if (start + duration > to) isDone = false;
            if (start >= to || start + duration <= from) continue;
            const part = (now: number) =>
              Math.min(1, Math.max(0, (now - start) / duration));
            drawStroke(ctx, ink, stroke, part(from), part(to));
          }
        }
        return isDone;
      };

      if (!isDrawn) {
        draw(0, Number.POSITIVE_INFINITY);
        return;
      }
      const begin = performance.now() + ARRIVAL * 1000;
      let before = 0;
      const tick = (now: number) => {
        const time = Math.max(0, (now - begin) / 1000);
        const isDone = draw(before, time);
        before = time;
        if (!isDone) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const sizeOf = () => levels.current[0]?.offsetWidth ?? 0;
    let size = sizeOf();
    render(!isStill);
    const again = () => {
      clearTimeout(later);
      later = setTimeout(() => render(false), 120);
    };
    const sizes = new ResizeObserver(() => {
      if (sizeOf() !== size) again();
      size = sizeOf();
    });
    if (levels.current[0]) sizes.observe(levels.current[0]);
    const stopFollowingTheme = onThemeChange(() => render(false));
    const stopFollowingPixels = onPixelRatioChange(again);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      sizes.disconnect();
      stopFollowingTheme();
      stopFollowingPixels();
    };
  }, [isStill]);

  return LEVELS.map(({ name, z, box }, index) => {
    const style: LevelStyle = { '--z': z };
    return (
      <div
        key={name}
        // The place of the picture on the page.
        ref={index === 0 ? ref : undefined}
        className="paper-level paper-level-pieces"
        style={style}
      >
        <canvas
          ref={(canvas) => {
            levels.current[index] = canvas;
          }}
          className="absolute max-w-none"
          style={{
            left: `${(box.x / SPACE.width) * 100}%`,
            top: `${(box.y / SPACE.height) * 100}%`,
            width: `${(box.width / SPACE.width) * 100}%`,
            height: `${(box.height / SPACE.height) * 100}%`,
          }}
        />
      </div>
    );
  });
};

export default Compasses;
