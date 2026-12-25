import { expect } from 'storybook/test';

/**
 * For a story that is about a window 800 pixels wide, the narrowest that a
 * researcher is expected to have: spread into the story.
 */
export const IN_A_NARROW_WINDOW = {
  parameters: {
    viewport: {
      options: {
        narrowWindow: {
          name: 'Narrow window',
          styles: { width: '800px', height: '1000px' },
          type: 'tablet',
        },
      },
    },
  },
  globals: { viewport: { value: 'narrowWindow', isRotated: false } },
} as const;

/** How far down the page the middle of `element` is. */
export const middleOf = (element: Element | null | undefined): number => {
  if (element === null || element === undefined) throw new Error('Not drawn');
  const { top, height } = element.getBoundingClientRect();
  return top + height / 2;
};

/** The middles of two elements that are drawn in one line. */
export const expectLevel = async (
  first: Element | null | undefined,
  second: Element | null | undefined,
) => {
  await expect(
    Math.abs(middleOf(first) - middleOf(second)),
  ).toBeLessThanOrEqual(2);
};

/** Whether the name in the pill of `control` is drawn whole. */
export const expectPillNotCutShort = async (control: HTMLElement) => {
  const names = Array.from(
    control.querySelectorAll<HTMLElement>('[data-variable-pill-size] *'),
  ).filter((each) => getComputedStyle(each).textOverflow === 'ellipsis');
  await expect(names.length).toBeGreaterThan(0);
  for (const name of names) {
    await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  }
};
