import { seeded, type Stroke } from './strokes';

/* How the lines of a pencil are put on a canvas. */

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Ink = (color: string) => CanvasPattern | string;

const soft = (t: number) => t * t * (3 - 2 * t);

const TOOTH = 256;
let tooth: OffscreenCanvas | undefined;
/** The rough surface of the paper: the pencil reaches only its high parts. */
const paperTooth = () => {
  if (tooth) return tooth;
  const random = seeded(5);
  const noise = (cells: number) => {
    const grid = Array.from({ length: cells * cells }, random);
    return (x: number, y: number) => {
      const [u, v] = [(x / TOOTH) * cells, (y / TOOTH) * cells];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [s, t] = [soft(u - i), soft(v - j)];
      const at = (p: number, q: number) =>
        grid[(q % cells) * cells + (p % cells)] ?? 0;
      return (
        (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) +
        (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
      );
    };
  };
  const [fine, middle, coarse] = [noise(128), noise(64), noise(22)];
  const canvas = new OffscreenCanvas(TOOTH, TOOTH);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(TOOTH, TOOTH);
    for (let y = 0; y < TOOTH; y += 1)
      for (let x = 0; x < TOOTH; x += 1) {
        const height =
          fine(x, y) * 0.45 + middle(x, y) * 0.35 + coarse(x, y) * 0.2;
        const t = Math.min(1, Math.max(0, (height - 0.24) / 0.27));
        image.data[(y * TOOTH + x) * 4 + 3] =
          255 * (0.12 + 0.88 * t * t * (3 - 2 * t));
      }
    ctx.putImageData(image, 0, 0);
  }
  tooth = canvas;
  return canvas;
};

/**
 * Returns what makes the ink of a color, which has the tooth of the paper in it.
 * `scale` is the number of pixels of the canvas in a unit of the drawing.
 */
export const pencilBox = (ctx: Context, scale: number): Ink => {
  const inks = new Map<string, CanvasPattern | string>();
  return (color: string) => {
    const known = inks.get(color);
    if (known) return known;
    const tile = new OffscreenCanvas(TOOTH, TOOTH);
    const paint = tile.getContext('2d');
    if (paint) {
      paint.drawImage(paperTooth(), 0, 0);
      paint.globalCompositeOperation = 'source-in';
      paint.fillStyle = color;
      paint.fillRect(0, 0, TOOTH, TOOTH);
    }
    const pattern = ctx.createPattern(tile, 'repeat');
    pattern?.setTransform(new DOMMatrix().scale(1 / scale));
    const ink = pattern ?? color;
    inks.set(color, ink);
    return ink;
  };
};

/** Draws the part of a stroke between two of its fractions. */
export const drawStroke = (
  ctx: Context,
  ink: Ink,
  { points, width, press, color }: Stroke,
  from = 0,
  to = 1,
) => {
  const count = points.length - 1;
  const [first, last] = [Math.round(from * count), Math.round(to * count)];
  ctx.strokeStyle = ink(color);
  for (let index = first; index < last; index += 1) {
    const [a, b] = [points[index], points[index + 1]];
    if (!a || !b) continue;
    // Lighter where the pencil lands and leaves, and a little uneven.
    const ends = Math.min(1, 0.45 + Math.min(index + 1, count - index) * 0.28);
    const uneven = 0.86 + 0.14 * Math.sin(index * 0.7 + a[0]);
    ctx.globalAlpha = press * ends * uneven;
    ctx.lineWidth = width * (0.72 + 0.28 * ends) * uneven;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0] + (b[0] - a[0]) * 0.04, b[1] + (b[1] - a[1]) * 0.04);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

/** The pencils, as CSS colors that follow the theme. */
const PENCILS = {
  graphite: 'color-mix(in oklab, var(--paper-words) 86%, var(--paper-page))',
  circle: 'color-mix(in oklab, var(--cut-rim) 72%, var(--paper-words))',
  person: 'color-mix(in oklab, var(--cut-f) 62%, var(--paper-words))',
  violet: 'color-mix(in oklab, var(--cut-f) 50%, var(--cut-rim))',
  tie: 'var(--cut-rim)',
  green: 'var(--cut-a)',
  light: 'var(--cut-a)',
  mustard: 'var(--cut-b)',
  coral: 'var(--cut-c)',
  paper: 'var(--paper-page)',
} as const;
export type PencilColor = keyof typeof PENCILS;

/** The values that the colors of the pencils have now, at an element. */
export const readPencils = (element: HTMLElement) => {
  const probe = document.createElement('span');
  probe.hidden = true;
  element.append(probe);
  const values = new Map<string, string>();
  for (const [name, color] of Object.entries(PENCILS)) {
    probe.style.color = color;
    values.set(name, getComputedStyle(probe).color);
  }
  probe.remove();
  return (name: string) => values.get(name) ?? 'gray';
};

/** The number of pixels of a canvas in a CSS pixel. */
export const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);

const onRootChange = (attributes: string[]) => (callback: () => void) => {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: attributes });
  return () => observer.disconnect();
};

/** Calls back when the page changes between light and dark colors. */
export const onThemeChange = onRootChange(['data-theme']);

/** Calls back when the words, and perhaps their direction, have changed. */
export const onLanguageChange = onRootChange(['lang', 'dir']);

/** Calls back when the window has moved to a screen with other pixels. */
export const onPixelRatioChange = (callback: () => void) => {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  let query: MediaQueryList | undefined;
  const listen = () => {
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener('change', change, { once: true });
  };
  const change = () => {
    listen();
    callback();
  };
  listen();
  return () => query?.removeEventListener('change', change);
};
