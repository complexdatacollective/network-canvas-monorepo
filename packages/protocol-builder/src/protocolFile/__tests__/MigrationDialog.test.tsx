import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';

import MigrationDialog from '../MigrationDialog.tsx';

const renderDialog = (
  props: Partial<ComponentProps<typeof MigrationDialog>> = {},
) => {
  const onOpenChange = vi.fn();
  render(
    <MigrationDialog
      open
      onOpenChange={onOpenChange}
      title="Upgrade this protocol?"
      introduction={<p>A copy will be upgraded.</p>}
      changes={[
        { version: 901, notes: '- Adds experiments' },
        { version: 902, notes: '- Adds languages' },
      ]}
      confirmLabel="Upgrade"
      onConfirm={() => Promise.resolve()}
      {...props}
    />,
  );
  return onOpenChange;
};

const confirm = () => screen.getByRole('button', { name: 'Upgrade' });

describe('MigrationDialog', () => {
  it('lists the changes of each schema version', () => {
    renderDialog();

    expect(screen.getByText('A copy will be upgraded.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'If you upgrade, the following changes will be made to your protocol:',
      ),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual([
      'Changes in schema version 901:',
      'Changes in schema version 902:',
    ]);
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent?.trim()),
    ).toEqual(['Adds experiments', 'Adds languages']);
  });

  it('introduces no changes when there are none', () => {
    renderDialog({ changes: [] });

    expect(
      screen.queryByText(/following changes will be made/),
    ).not.toBeInTheDocument();
  });

  it('gives the answers to onConfirm, once, while the upgrade runs', async () => {
    const user = userEvent.setup();
    let finish = () => {};
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const onOpenChange = renderDialog({
      onConfirm,
      children: (
        <Field
          name="copyName"
          label="Name of the copy"
          component={InputField}
          initialValue="Study"
        />
      ),
    });

    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ copyName: 'Study' });

    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // It is too late to cancel the upgrade.
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => {
      finish();
      await Promise.resolve();
    });
  });

  it('stays open and says so when the upgrade fails', async () => {
    const onOpenChange = renderDialog({
      onConfirm: () => Promise.reject(new Error('offline')),
    });

    await userEvent.click(confirm());

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(confirm()).toBeEnabled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('asks to be closed when the upgrade is cancelled', async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    const onOpenChange = renderDialog({ onConfirm });

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
