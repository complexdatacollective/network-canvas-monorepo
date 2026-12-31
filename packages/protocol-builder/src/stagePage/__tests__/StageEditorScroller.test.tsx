import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { COVERED_PROBE_PROPS, hostBarsStyle } from '../../fields/hostBars.ts';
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
    expect(expected).toHaveLength(4);
    for (const [property, value] of expected) {
      expect(scroller.style.getPropertyValue(property)).toBe(value);
    }
  });

  it('keeps a popover clear of a header above the bars, but not what sticks to the page', () => {
    const { container } = render(
      <StageEditorScroller
        coveredTop="3rem"
        windowCoveredTop="8rem"
        coveredBottom="0px"
      >
        <span {...COVERED_PROBE_PROPS} />
      </StageEditorScroller>,
    );
    const scroller = container.firstElementChild;
    if (!(scroller instanceof HTMLElement)) throw new Error('No scroller');
    const { style } = scroller;
    expect(style.getPropertyValue('--protocol-builder-covered-top')).toBe(
      '3rem',
    );
    expect(style.scrollPaddingBlockStart).toBe('3rem');
    // What a popover opened from a pill measures.
    const probe = scroller.querySelector('span');
    expect(probe?.style.marginTop).toBe(
      'var(--protocol-builder-window-covered-top, 0px)',
    );
    expect(
      style.getPropertyValue('--protocol-builder-window-covered-top'),
    ).toBe('8rem');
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
