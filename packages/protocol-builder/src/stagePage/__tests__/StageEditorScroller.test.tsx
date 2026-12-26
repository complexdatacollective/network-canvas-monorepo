import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { hostBarsStyle } from '../../fields/hostBars.ts';
import StageEditorScroller from '../StageEditorScroller.tsx';

describe('what the stage editor’s page scrolls in', () => {
  it('tells the editor how much of the page the host’s bars cover', () => {
    const { container } = render(
      <StageEditorScroller coveredTop="var(--top-bar)" coveredBottom="3rem">
        <p>The editor</p>
      </StageEditorScroller>,
    );
    const scroller = container.firstElementChild;
    if (!(scroller instanceof HTMLElement)) throw new Error('No scroller');
    const expected = Object.entries(
      hostBarsStyle({
        top: 'var(--top-bar)',
        bottom: '3rem',
      }),
    );
    expect(expected).toHaveLength(3);
    for (const [property, value] of expected) {
      expect(scroller.style.getPropertyValue(property)).toBe(value);
    }
  });

  it('scrolls what it brings into view clear of the host’s bars', () => {
    const { container } = render(
      <StageEditorScroller coveredTop="var(--top-bar)" coveredBottom="3rem">
        <p>The editor</p>
      </StageEditorScroller>,
    );
    const scroller = container.firstElementChild;
    if (!(scroller instanceof HTMLElement)) throw new Error('No scroller');
    expect(scroller.style.scrollPaddingBlockStart).toBe('var(--top-bar)');
    expect(scroller.style.scrollPaddingBlockEnd).toBe('3rem');
  });
});
