import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { useDiscardStageDialog } from '~/components/navigation/useDiscardStageDialog';
import { frescoLocales } from '~/i18n/locales';

const onAnswer = vi.fn<(answer: boolean) => void>();

function Leave() {
  const ask = useDiscardStageDialog();
  return (
    <button type="button" onClick={() => void ask().then(onAnswer)}>
      Leave
    </button>
  );
}

const openDialog = async () => {
  onAnswer.mockClear();
  render(
    <AppI18nProvider locale="en" locales={frescoLocales}>
      <DialogProvider>
        <Leave />
      </DialogProvider>
    </AppI18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  return screen.findByRole('dialog', {
    name: 'Discard unsaved stage changes?',
  });
};

describe('useDiscardStageDialog', () => {
  it('starts on the button that keeps the changes', async () => {
    await openDialog();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Keep editing' }),
      ).toHaveFocus(),
    );
  });

  it.each([
    ['Keep editing', false],
    ['Discard changes and leave', true],
  ])('answers "%s" with %s', async (name, answer) => {
    await openDialog();
    fireEvent.click(screen.getByRole('button', { name }));
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledExactlyOnceWith(answer),
    );
  });

  it('keeps the changes when the dialog is dismissed', async () => {
    const dialog = await openDialog();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() =>
      expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false),
    );
  });
});
