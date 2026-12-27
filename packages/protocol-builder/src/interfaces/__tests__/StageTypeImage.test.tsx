import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { STAGE_TYPES } from '../../stage-types.ts';
import StageTypeImage from '../StageTypeImage.tsx';

describe('StageTypeImage', () => {
  it.each(STAGE_TYPES)('draws the illustration of %s', (type) => {
    const { container } = render(<StageTypeImage type={type} />);

    expect(container.querySelector('svg')).toHaveAttribute(
      'data-interface',
      type,
    );
  });

  it('is hidden from assistive technology', () => {
    const { container } = render(<StageTypeImage type="Sociogram" />);

    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.queryByRole('img')).toBeNull();
  });

  // `toString` is on every object, so a lookup by name alone would find it.
  it.each(['SomeFutureInterface', 'toString'])(
    'draws nothing for the unknown type %s',
    (type) => {
      const { container } = render(<StageTypeImage type={type} />);

      expect(container).toBeEmptyDOMElement();
    },
  );

  it('draws the configured colours and background, with the given classes', () => {
    const { container } = render(
      <StageTypeImage
        type="Sociogram"
        colors={{ node: ['node-color-seq-4'] }}
        background={{ imageUrl: 'data:image/png;base64,AAAA' }}
        className="rounded-sm"
      />,
    );

    expect(container.querySelector('svg')).toHaveClass('rounded-sm');
    expect(
      container
        .querySelector<SVGElement>('[data-theme-interview]')
        ?.style.getPropertyValue('--illustration-node-0'),
    ).toBe('var(--node-4)');
    expect(container.querySelector('image')).toHaveAttribute(
      'href',
      'data:image/png;base64,AAAA',
    );
  });
});
