import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  enqueueProtocolValidationDialogEvent,
  takeProtocolValidationDialogEvents,
} from '~/utils/protocolValidationDialogQueue';

vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

import ProtocolValidationDialogReporter from '../ProtocolValidationDialogReporter';

const TECHNICAL_DETAILS =
  'stages.0.label: Too small: expected string to have >=1 characters';

const onRevert = vi.fn();
const onReturnToStart = vi.fn();
const onClose = vi.fn();

const renderReporter = () =>
  render(
    <DialogProvider>
      <ProtocolValidationDialogReporter />
    </DialogProvider>,
  );

const openRecoveryDialog = async () => {
  await act(async () => {
    enqueueProtocolValidationDialogEvent({
      type: 'open',
      id: 'invalid-protocol',
      failure: {
        reason: 'issues',
        protocol: { stages: [{ id: 'friends', label: '' }] },
        issues: [
          {
            code: 'too_small',
            path: ['stages', 0, 'label'],
            message: 'Too small: expected string to have >=1 characters',
          },
        ],
      },
      technicalDetails: TECHNICAL_DETAILS,
      onRevert,
      onReturnToStart,
      onClose,
    });
  });

  return await screen.findByRole('dialog', {
    name: 'Protocol Validation Failed',
  });
};

describe('ProtocolValidationDialogReporter', () => {
  beforeEach(() => {
    takeProtocolValidationDialogEvents();
    onRevert.mockReset();
    onReturnToStart.mockReset();
    onClose.mockReset();
  });

  it('offers exactly revert and return-to-start recovery actions', async () => {
    renderReporter();
    const dialog = await openRecoveryDialog();

    expect(
      within(dialog).getByRole('button', {
        name: 'Revert to Last Valid State',
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Return to Start Screen' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
  });

  it('cannot be dismissed with Escape', async () => {
    renderReporter();
    const dialog = await openRecoveryDialog();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(dialog).toBeVisible();
    });
    expect(onRevert).not.toHaveBeenCalled();
    expect(onReturnToStart).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('describes the problem, and copies the technical details without showing them', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    renderReporter();
    const dialog = await openRecoveryDialog();

    const problems = within(dialog).getByRole('list', {
      name: 'A stage without a name',
    });
    expect(problems).toHaveTextContent('Name');
    expect(problems).toHaveTextContent('A required value is missing.');
    expect(dialog).not.toHaveTextContent('Too small');

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Copy technical details' }),
    );
    expect(writeText).toHaveBeenCalledExactlyOnceWith(TECHNICAL_DETAILS);
    expect(
      await within(dialog).findByRole('button', { name: 'Copied!' }),
    ).toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('runs only the selected recovery action', async () => {
    renderReporter();
    let dialog = await openRecoveryDialog();

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Revert to Last Valid State',
      }),
    );

    expect(onRevert).toHaveBeenCalledTimes(1);
    expect(onReturnToStart).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    dialog = await openRecoveryDialog();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Return to Start Screen' }),
    );

    expect(onReturnToStart).toHaveBeenCalledTimes(1);
    expect(onRevert).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
