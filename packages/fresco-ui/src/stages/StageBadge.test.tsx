import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StageBadge } from './StageBadge';
import { isStageType, STAGE_TYPES, stageTypeColorStyle } from './stageTypes';

const disc = (container: HTMLElement) => {
  const element = container.querySelector('svg')?.parentElement;
  if (!element) throw new Error('the badge must draw an icon on a disc');
  return element;
};

describe('StageBadge', () => {
  it.each(Object.keys(STAGE_TYPES).filter(isStageType))(
    'draws %s in the colours of its stage type',
    (type) => {
      const { container } = render(<StageBadge type={type} />);
      const { color, contrast } = stageTypeColorStyle(type);
      expect(disc(container).style.backgroundColor).toBe(color);
      expect(disc(container).style.color).toBe(contrast);
    },
  );

  it('draws the icon of the stage type', () => {
    const { container } = render(<StageBadge type="FinishSession" />);
    expect(container.querySelector('svg')).toHaveClass('lucide-flag');
  });

  it('draws a neutral disc for a type that this build does not know', () => {
    const { container } = render(<StageBadge type="HolographicCensus" />);
    expect(disc(container).style.backgroundColor).toBe('var(--color-neutral)');
    expect(disc(container).style.color).toBe('var(--color-neutral-contrast)');
  });

  it('does not take a name from the prototype for a stage type', () => {
    const { container } = render(<StageBadge type="constructor" />);
    expect(disc(container).style.backgroundColor).toBe('var(--color-neutral)');
  });

  it('is decoration without a label, and a named image with one', () => {
    const { container, rerender } = render(<StageBadge type="Information" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    rerender(<StageBadge type="Information" label="Information" />);
    expect(screen.getByRole('img', { name: 'Information' })).toBeVisible();
    expect(container.firstElementChild).not.toHaveAttribute('aria-hidden');
  });

  it('takes the size that it is given', () => {
    const { container } = render(<StageBadge type="Information" size={72} />);
    expect(container.firstElementChild).toHaveStyle({
      width: '72px',
      height: '72px',
    });
    expect(disc(container)).toHaveStyle({ width: '56px', height: '56px' });
  });
});
