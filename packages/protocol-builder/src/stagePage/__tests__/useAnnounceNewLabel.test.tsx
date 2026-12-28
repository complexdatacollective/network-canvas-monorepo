import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useAnnounceNewLabel } from '../useAnnounceNewLabel.ts';

const Leave = ({ label }: { label: string }) => (
  <div lang="es">
    <button type="button" {...useAnnounceNewLabel(label)}>
      {label}
    </button>
    <button type="button">Other</button>
  </div>
);

const focus = (name: string) =>
  act(() => screen.getByRole('button', { name }).focus());

describe('useAnnounceNewLabel', () => {
  it('announces each new label of the focused button, in its language', () => {
    const { rerender } = render(<Leave label="Cancel" />);
    focus('Cancel');
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    rerender(<Leave label="Return to Stages" />);
    expect(status).toHaveTextContent('Return to Stages');
    expect(status).toHaveAttribute('lang', 'es');
    rerender(<Leave label="Cancel" />);
    expect(status).toHaveTextContent('Cancel');
  });

  it('announces nothing when another control has focus', () => {
    const { rerender } = render(<Leave label="Cancel" />);
    focus('Cancel');
    focus('Other');
    rerender(<Leave label="Return to Stages" />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
