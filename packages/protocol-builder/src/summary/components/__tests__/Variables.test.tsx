import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Variable } from '@codaco/protocol-validation';

import Variables from '../Variables.tsx';

afterEach(cleanup);

const variables = {
  'consent-preference': {
    name: 'consentPreference',
    type: 'categorical',
    options: [
      { value: 'preferNotToSay', label: 'Prefer not to say' },
      { value: 'yes', label: 'Yes' },
    ],
  } as unknown as Variable,
};

describe('printable summary attribute table', () => {
  it('renders each option value verbatim', () => {
    render(<Variables variables={variables} />);

    const [, optionsTable] = screen.getAllByRole('table');
    if (!optionsTable) throw new Error('The attribute has no options table.');

    expect(within(optionsTable).getByText('preferNotToSay')).toBeVisible();
  });
});
