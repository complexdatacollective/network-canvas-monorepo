import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import { ProtocolReadOnlyContext } from '~/hooks/useProtocolReadOnly';

vi.mock('~/utils/assetUtils', () => ({
  getAssetBlobUrl: vi.fn(async () => 'blob:resource-preview'),
  revokeBlobUrl: vi.fn(),
}));

import AssetCard from './AssetCard';

const itemProps: ItemProps = {
  ref: vi.fn(),
  tabIndex: 0,
  role: 'option',
};

const renderCard = (parent?: React.ReactNode) =>
  render(
    parent ?? (
      <AssetCard
        id="resource"
        name="Responsive background"
        type="image"
        itemProps={itemProps}
      />
    ),
  );

/** Opens the menu of a resource's card and finds one of its actions. */
const findAction = async (resource: string, action: string) => {
  await userEvent.click(
    await screen.findByRole('button', { name: `Actions for ${resource}` }),
  );
  return screen.findByRole('menuitem', { name: action });
};

describe('AssetCard', () => {
  it('renders image resources on the Interview background', async () => {
    const { getByRole } = renderCard();

    const image = await waitFor(() =>
      getByRole('img', { name: 'Responsive background' }),
    );

    expect(image.closest('[data-theme-interview]')).not.toBeNull();
  });
});

describe('AssetCard actions while another tab owns the protocol', () => {
  const renderActions = ({
    readOnly,
    isUnresolved = false,
  }: {
    readOnly: boolean;
    isUnresolved?: boolean;
  }) => {
    const handlers = {
      onDelete: vi.fn(),
      onDownload: vi.fn(),
      onPreview: vi.fn(),
      onReplace: vi.fn(),
    };
    render(
      <ProtocolReadOnlyContext value={readOnly}>
        <AssetCard
          id="resource"
          name="Participants"
          type="network"
          isUnresolved={isUnresolved}
          itemProps={itemProps}
          {...handlers}
        />
      </ProtocolReadOnlyContext>,
    );
    return handlers;
  };

  it('deletes and replaces when the protocol is editable', async () => {
    const handlers = renderActions({ readOnly: false, isUnresolved: true });

    await userEvent.click(
      await findAction('Participants', 'Add the missing file'),
    );
    expect(handlers.onReplace).toHaveBeenCalledExactlyOnceWith('resource');

    await userEvent.click(await findAction('Participants', 'Delete resource'));
    expect(handlers.onDelete).toHaveBeenCalledExactlyOnceWith(
      'resource',
      false,
    );
  });

  it('keeps the delete action in place but disabled', async () => {
    const handlers = renderActions({ readOnly: true });

    const remove = await findAction('Participants', 'Delete resource');
    expect(remove).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(remove);
    expect(handlers.onDelete).not.toHaveBeenCalled();
  });

  it('keeps the replace action in place but disabled for a missing file', async () => {
    const handlers = renderActions({ readOnly: true, isUnresolved: true });

    const replace = await findAction('Participants', 'Add the missing file');
    expect(replace).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(replace);
    expect(handlers.onReplace).not.toHaveBeenCalled();
  });

  it('leaves preview and download working', async () => {
    const handlers = renderActions({ readOnly: true });

    await userEvent.click(await findAction('Participants', 'Preview resource'));
    await userEvent.click(
      await findAction('Participants', 'Download resource'),
    );
    expect(handlers.onPreview).toHaveBeenCalledExactlyOnceWith('resource');
    expect(handlers.onDownload).toHaveBeenCalledExactlyOnceWith('resource');
  });
});
