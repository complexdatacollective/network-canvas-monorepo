import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ItemProps } from '@codaco/fresco-ui/collection/types';

import type { EditorAccess } from '../../host/editorHost.ts';
import { ReadOnlyReason } from '../../host/ReadOnlyReason.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import LibraryCard, { type LibraryCardProps } from '../LibraryCard.tsx';
import {
  findAction,
  protocolWith,
  withResources,
} from './resourcesFixture.tsx';

const itemProps: ItemProps = { ref: vi.fn(), tabIndex: 0, role: 'option' };

const READ_ONLY: EditorAccess = {
  state: 'readOnly',
  reason: { kind: 'ownOtherTab' },
};

const renderCard = (
  card: Partial<LibraryCardProps>,
  access: EditorAccess = { state: 'editing' },
) => {
  const handlers = {
    onDelete: vi.fn(),
    onDownload: vi.fn(),
    onPreview: vi.fn(),
    onReplace: vi.fn(),
  };
  const host = createMemoryEditorHost({ protocol: protocolWith({}), access });
  const openUrl = vi.fn(async () => ({
    url: 'blob:picture',
    release: () => {},
  }));
  renderWithEditorHost(
    <ReadOnlyReason>
      <LibraryCard
        id="resource"
        name="Participants"
        kind="network"
        used
        missing={false}
        itemProps={itemProps}
        {...handlers}
        {...card}
      />
    </ReadOnlyReason>,
    { host: withResources(host, { openUrl }) },
  );
  return { ...handlers, openUrl };
};

describe('LibraryCard', () => {
  it('renders image resources on the Interview background', async () => {
    renderCard({ kind: 'image', name: 'Responsive background' });

    const image = await screen.findByRole('img', {
      name: 'Responsive background',
    });
    expect(image).toHaveAttribute('src', 'blob:picture');
    expect(image.closest('[data-theme-interview]')).not.toBeNull();
  });

  it('reads no file that it does not show', () => {
    const { openUrl } = renderCard({ kind: 'network' });
    expect(openUrl).not.toHaveBeenCalled();
  });

  it('deletes and replaces when the protocol is editable', async () => {
    const handlers = renderCard({ missing: true });

    await userEvent.click(
      await findAction('Participants', 'Add the missing file'),
    );
    expect(handlers.onReplace).toHaveBeenCalledExactlyOnceWith('resource');

    await userEvent.click(await findAction('Participants', 'Delete resource'));
    expect(handlers.onDelete).toHaveBeenCalledExactlyOnceWith('resource');
  });

  it.each(['Delete resource', 'Add the missing file'])(
    'keeps "%s" in place but disabled, with the reason, while the protocol is read-only',
    async (name) => {
      const handlers = renderCard({ missing: true }, READ_ONLY);

      const action = await findAction('Participants', name);
      expect(action).toHaveAttribute('aria-disabled', 'true');
      expect(action).toHaveAccessibleDescription(
        'You are editing this protocol in another tab, so you can read it here but not change it.',
      );

      fireEvent.click(action);
      expect(handlers.onDelete).not.toHaveBeenCalled();
      expect(handlers.onReplace).not.toHaveBeenCalled();
    },
  );

  it('leaves preview and download working while the protocol is read-only', async () => {
    const handlers = renderCard({}, READ_ONLY);

    await userEvent.click(await findAction('Participants', 'Preview resource'));
    await userEvent.click(
      await findAction('Participants', 'Download resource'),
    );
    expect(handlers.onPreview).toHaveBeenCalledExactlyOnceWith('resource');
    expect(handlers.onDownload).toHaveBeenCalledExactlyOnceWith('resource');
  });

  it('offers no download of an API key', async () => {
    renderCard({ kind: 'apikey' });
    await findAction('Participants', 'Preview resource');
    expect(
      screen.queryByRole('menuitem', { name: 'Download resource' }),
    ).toBeNull();
  });
});
