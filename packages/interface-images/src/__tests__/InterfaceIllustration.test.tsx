import { render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';

import { stageSchema, type StageType } from '@codaco/protocol-validation';

import InterfaceIllustration, {
  isIllustratedInterface,
} from '../InterfaceIllustration.tsx';

const STAGE_TYPES: StageType[] = stageSchema.options.map(
  ({ shape }) => shape.type.value,
);

const elementIn = <T extends Element>(
  root: ParentNode,
  selector: string,
  kind: new () => T,
): T => {
  const element = root.querySelector(selector);
  if (!(element instanceof kind)) throw new Error(`No ${selector} was drawn.`);
  return element;
};

const draw = (props: ComponentProps<typeof InterfaceIllustration>) => {
  const { container } = render(<InterfaceIllustration {...props} />);
  const svg = elementIn(container, 'svg', SVGSVGElement);
  const drawing = elementIn(svg, '[data-theme-interview]', SVGGElement);
  const [backdrop, ...marks] = drawing.querySelectorAll(
    'path, rect, circle, line, image',
  );
  return {
    svg,
    drawing,
    backdrop,
    marks,
    property: (name: string) => drawing.style.getPropertyValue(name),
  };
};

const SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];

describe('the interfaces that have an illustration', () => {
  it('are the stage types of the schema', () => {
    expect(STAGE_TYPES.length).toBeGreaterThan(0);
    expect(STAGE_TYPES.filter((type) => !isIllustratedInterface(type))).toEqual(
      [],
    );
  });

  it.each(['', 'Sociogramme', 'toString', '__proto__'])(
    'do not include %j',
    (type) => {
      expect(isIllustratedInterface(type)).toBe(false);
    },
  );

  it('each have a drawing of their own', () => {
    const drawings = STAGE_TYPES.map(
      (type) => draw({ type }).drawing.innerHTML,
    );
    expect(new Set(drawings).size).toBe(STAGE_TYPES.length);
  });
});

describe.each(STAGE_TYPES)('the %s illustration', (type) => {
  it('is drawn over a backdrop that fills a 4:3 viewBox', () => {
    const { svg, backdrop, marks } = draw({ type });
    const viewBox = svg.getAttribute('viewBox')?.split(' ').map(Number) ?? [];
    const [, , width = 0, height = 0] = viewBox;

    expect(width).toBeGreaterThan(0);
    expect(width / height).toBeCloseTo(4 / 3);
    expect(
      ['x', 'y', 'width', 'height'].map((name) =>
        Number(backdrop?.getAttribute(name)),
      ),
    ).toEqual(viewBox);
    expect(marks.length).toBeGreaterThan(1);
  });

  it('can be repeated on a page and needs no translation', () => {
    const { svg } = draw({ type });

    expect(svg.querySelectorAll('[id]')).toHaveLength(0);
    expect(svg.querySelectorAll('text, title, desc')).toHaveLength(0);
    expect(svg.textContent).toBe('');
  });

  it('uses only colours that the component sets', () => {
    const { drawing, property } = draw({ type });
    const used = [
      ...drawing.innerHTML.matchAll(/var\((--illustration-[^)]+)\)/g),
    ].flatMap(([, name]) => name ?? []);

    expect(used.filter((name) => property(name) === '')).toEqual([]);
  });
});

describe('the accessible name', () => {
  it('is the label, on an image', () => {
    const { svg } = draw({ type: 'Sociogram', label: 'The Sociogram stage' });

    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('The Sociogram stage');
    expect(svg.hasAttribute('aria-hidden')).toBe(false);
  });

  it('is absent from a decorative picture, which is hidden', () => {
    const { svg } = draw({ type: 'Sociogram' });

    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.hasAttribute('role')).toBe(false);
    expect(svg.hasAttribute('aria-label')).toBe(false);
  });
});

it('puts className on the svg', () => {
  const { svg } = draw({ type: 'Sociogram', className: 'w-full rounded' });

  expect(svg.getAttribute('class')).toBe('w-full rounded');
});

describe('the colours', () => {
  it('repeat over the slots', () => {
    const { property } = draw({
      type: 'Sociogram',
      colors: {
        node: ['node-color-seq-3', 'node-color-seq-5'],
        edge: ['edge-color-seq-2', 'edge-color-seq-4', 'edge-color-seq-6'],
      },
    });

    expect(
      SLOTS.map((slot) => property(`--illustration-node-${slot}`)),
    ).toEqual([3, 5, 3, 5, 3, 5, 3, 5].map((color) => `var(--node-${color})`));
    expect(
      SLOTS.map((slot) => property(`--illustration-edge-${slot}`)),
    ).toEqual([2, 4, 6, 2, 4, 6, 2, 4].map((color) => `var(--edge-${color})`));
  });

  it('are the first of the theme for a stage with no types', () => {
    const { property } = draw({
      type: 'Sociogram',
      colors: { node: [], edge: [] },
    });

    for (const slot of SLOTS) {
      expect(property(`--illustration-node-${slot}`)).toBe('var(--node-1)');
      expect(property(`--illustration-edge-${slot}`)).toBe('var(--edge-1)');
    }
  });

  it('of a scale, a condition and an area are those of the stage', () => {
    const { property } = draw({
      type: 'Geospatial',
      colors: {
        ordinal: 'ord-color-seq-10',
        condition: 'node-color-seq-4',
        area: 'cat-color-seq-7',
      },
    });

    expect(property('--illustration-ordinal')).toBe('var(--ord-10)');
    expect(property('--illustration-condition')).toBe('var(--node-4)');
    expect(property('--illustration-area')).toBe('var(--cat-7)');
  });

  it('all have a default', () => {
    const { property } = draw({ type: 'Geospatial' });

    expect(property('--illustration-node-0')).toBe('var(--node-1)');
    expect(property('--illustration-edge-0')).toBe('var(--edge-1)');
    expect(property('--illustration-ordinal')).toBe('var(--ord-1)');
    expect(property('--illustration-condition')).toBe('var(--node-6)');
    expect(property('--illustration-area')).toBe('var(--ord-1)');
  });
});

const CANVAS_TYPES = [
  'Sociogram',
  'Narrative',
  'NetworkComposer',
] as const satisfies StageType[];

describe.each(CANVAS_TYPES)('the canvas of the %s illustration', (type) => {
  const markCount = (background: 'circles' | 'blank' | undefined) =>
    draw({ type, background }).marks.length;

  it('shows three circles by default', () => {
    expect(markCount('circles')).toBe(markCount('blank') + 3);
    expect(markCount(undefined)).toBe(markCount('circles'));
  });

  it('shows the given image in place of the circles', () => {
    const { drawing, marks } = draw({
      type,
      background: { imageUrl: 'blob:map' },
    });
    const images = [...drawing.querySelectorAll('image')];

    expect(images.map((image) => image.getAttribute('href'))).toEqual([
      'blob:map',
    ]);
    expect(marks).toHaveLength(markCount('blank') + 1);
  });

  it('shows no image otherwise', () => {
    for (const background of ['circles', 'blank'] as const) {
      expect(
        draw({ type, background }).drawing.querySelectorAll('image'),
      ).toHaveLength(0);
    }
  });
});
