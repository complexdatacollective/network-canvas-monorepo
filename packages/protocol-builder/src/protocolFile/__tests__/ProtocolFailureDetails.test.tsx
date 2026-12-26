import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import ProtocolFailureDetails from '../ProtocolFailureDetails.tsx';

it('shows the technical details when asked', async () => {
  render(<ProtocolFailureDetails detail="stages[0]: Invalid input" />);

  const details = screen.getByRole('button', {
    name: 'Technical details (English)',
  });
  expect(details).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(details);
  expect(details).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('stages[0]: Invalid input')).toHaveAttribute(
    'lang',
    'en',
  );
});
