import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ProtocolValidationFailedDetails, {
  type ProtocolValidationFailure,
} from '../ProtocolValidationFailedDetails.tsx';

const renderDetails = (
  failure: ProtocolValidationFailure,
  props: Partial<ComponentProps<typeof ProtocolValidationFailedDetails>> = {},
) =>
  // No host: the dialog is also shown while no protocol is open.
  render(
    <ProtocolValidationFailedDetails
      failure={failure}
      technicalDetails="The details"
      context="opening"
      appName="Fresco"
      onCopyError={() => undefined}
      {...props}
    />,
  );

describe('ProtocolValidationFailedDetails', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the application that expected another schema version', () => {
    renderDetails({ reason: 'schema-version', found: 7, expected: 9 });

    expect(
      screen.getByText(/Fresco expected schema version 9/),
    ).toBeInTheDocument();
  });

  it('names the application that could not check the protocol', () => {
    renderDetails({ reason: 'check-failed' }, { context: 'editing' });

    expect(
      screen.getByText(/^Fresco could not check whether/),
    ).toBeInTheDocument();
  });

  it('names the application that does not recognize a setting', () => {
    renderDetails({
      reason: 'issues',
      protocol: { stages: [{ label: 'Welcome' }] },
      issues: [
        {
          code: 'unrecognized_keys',
          path: ['stages', 0],
          message: 'Unrecognized key',
          params: { keys: ['colour'] },
        },
      ],
    });

    expect(
      screen.getByText('Fresco does not recognize this setting: “colour”.'),
    ).toBeInTheDocument();
  });

  it('gives the app an error from copying the technical details', async () => {
    const onCopyError = vi.fn();
    const refusal = new Error('The clipboard is not available.');
    vi.stubGlobal('navigator', {
      clipboard: { writeText: () => Promise.reject(refusal) },
    });
    renderDetails({ reason: 'check-failed' }, { onCopyError });

    fireEvent.click(
      screen.getByRole('button', { name: /copy/i, hidden: true }),
    );

    await waitFor(() => expect(onCopyError).toHaveBeenCalledWith(refusal));
  });
});
