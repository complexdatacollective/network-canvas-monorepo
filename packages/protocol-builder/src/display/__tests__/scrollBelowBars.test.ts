import { afterEach, describe, expect, it, vi } from 'vitest';

import { scrollBelowBars } from '../scrollBelowBars.ts';

const addTarget = () => {
  const target = document.createElement('div');
  target.scrollIntoView = vi.fn();
  document.body.append(target);
  return target;
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('scrollBelowBars', () => {
  it('scrolls the target clear of the bars of the host, with the clearance below them', () => {
    const target = addTarget();
    let marginDuringScroll = '';
    target.scrollIntoView = vi.fn(() => {
      marginDuringScroll = target.style.scrollMarginTop;
    });

    scrollBelowBars(target, '1rem');

    expect(marginDuringScroll).toContain('var(--protocol-builder-covered-top');
    expect(marginDuringScroll).toContain('1rem');
    expect(target.scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      behavior: 'smooth',
      block: 'start',
    });
  });

  it('restores the scroll margin of the target on the next frame', async () => {
    const target = addTarget();
    target.style.scrollMarginTop = '4rem';

    scrollBelowBars(target, '1rem');
    expect(target.style.scrollMarginTop).not.toBe('4rem');

    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(target.style.scrollMarginTop).toBe('4rem');
  });
});
