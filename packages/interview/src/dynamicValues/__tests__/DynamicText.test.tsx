import { DirectionProvider } from '@base-ui/react/direction-provider';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DynamicMarkdown, DynamicTextParts } from '../DynamicText';
import type { DynamicTextPart } from '../resolveDynamicText';

const sentence = (name: string): DynamicTextPart[] => [
  'Thanks for joining, **',
  { name: 'name', text: name },
  '**.',
];

describe('DynamicMarkdown', () => {
  it('updates a value in place when it changes', () => {
    const { container, rerender } = render(
      <DynamicMarkdown parts={sentence('Ada')} />,
    );
    const value = container.querySelector('[data-dynamic-value]');
    expect(value?.textContent).toBe('Ada');

    rerender(<DynamicMarkdown parts={sentence('Grace')} />);

    // The same element, so the value is not remounted (and does not lose
    // anything a remount would discard) each time it changes.
    expect(container.querySelector('[data-dynamic-value]')).toBe(value);
    expect(value?.textContent).toBe('Grace');
    expect(container.textContent).toBe('Thanks for joining, Grace.');
  });
});

/**
 * A value is drawn isolated in the direction that the sentence's text
 * isolates it in: one with no direction of its own, such as "3+", in the
 * direction of the sentence, so that it reads right to left in a
 * right-to-left sentence, as it does in the text.
 */
describe('the direction a value is drawn in', () => {
  const values: DynamicTextPart[] = [
    'العمر ',
    { name: 'age', text: '3+' },
    ' و ',
    { name: 'name', text: 'Ann' },
    ' و ',
    { name: 'city', text: 'القاهرة' },
  ];
  const directionsIn = (direction: 'ltr' | 'rtl', markdown: boolean) => {
    const { container, unmount } = render(
      <DirectionProvider direction={direction}>
        {markdown ? (
          <DynamicMarkdown parts={values} />
        ) : (
          <DynamicTextParts parts={values} />
        )}
      </DirectionProvider>,
    );
    const directions = Array.from(
      container.querySelectorAll('[data-dynamic-value] bdi'),
      (value) => [value.textContent, value.getAttribute('dir')],
    );
    unmount();
    return directions;
  };

  for (const markdown of [false, true]) {
    it(`isolates each value as the text does${markdown ? ', in Markdown' : ''}`, () => {
      expect(directionsIn('rtl', markdown)).toStrictEqual([
        ['3+', 'rtl'],
        ['Ann', 'auto'],
        ['القاهرة', 'auto'],
      ]);
      expect(directionsIn('ltr', markdown)).toStrictEqual([
        ['3+', 'ltr'],
        ['Ann', 'ltr'],
        ['القاهرة', 'auto'],
      ]);
    });
  }
});
