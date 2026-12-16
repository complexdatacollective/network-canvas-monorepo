import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderResourceEditor } from '../../../resources/components/__tests__/renderResourceEditor.tsx';
import { withResourceProcedures } from '../../../resources/components/__tests__/resourceHost.ts';
import { selectBlock } from '../../../testing/selectBlock.ts';
import { useStageAssetBlocks } from '../StageAssetBlocks.tsx';
import { AssetBlockEditor, blocksIn } from './assetBlockEditor.tsx';

const HOST_UNAVAILABLE = 'the resource host is temporarily unavailable';

/**
 * The block a stage editor draws for a file in its text, exactly as the
 * editor gets it from `useStageAssetBlocks`: its own view, with its own file
 * field, over the resources of the open edit, in a field of text.
 */
function StageBlock({
  onChange,
}: Readonly<{ onChange?: (value: unknown) => void }>) {
  const { assetBlocks } = useStageAssetBlocks(true);
  if (assetBlocks === undefined) return null;
  return (
    <AssetBlockEditor
      View={assetBlocks.View}
      attributes={{ assetId: 'image-1' }}
      {...(onChange !== undefined && { onChange })}
    />
  );
}

/** Selects the block, which shows its tab, and opens its settings. */
const openSettings = async (user: ReturnType<typeof userEvent.setup>) => {
  await selectBlock(
    await screen.findByRole('textbox', { name: 'Content' }),
    'assetBlock',
  );
  await user.click(
    await screen.findByRole('button', { name: 'Image settings' }),
  );
};

describe('the settings of a file block in a stage editor', () => {
  it("leave the block's Delete, in its tab, as the only way to take the file away", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: unknown) => void>();
    renderResourceEditor({
      resources: [
        {
          kind: 'image',
          id: 'image-1',
          name: 'Neighbourhood photo',
          source: `${'a'.repeat(64)}.png`,
          bytes: 'png-bytes',
        },
      ],
      // A file the host cannot describe just now: the resource picker on its
      // own offers to remove its reference to it, as well as the block's
      // Delete.
      adapter: (host) =>
        withResourceProcedures(host, {
          inspect: () =>
            Promise.resolve({
              status: 'failed' as const,
              failure: {
                reason: 'unavailable' as const,
                message: HOST_UNAVAILABLE,
                retryable: true,
              },
            }),
        }),
      children: <StageBlock onChange={onChange} />,
    });

    await openSettings(user);
    const settings = within(
      await screen.findByRole('group', { name: 'Image settings' }),
    );

    // The file field is there, and has failed to describe its file, so the
    // absence below is the field's own and not a field still loading.
    expect(await settings.findByText(HOST_UNAVAILABLE)).toBeVisible();
    expect(
      settings.queryByRole('button', { name: 'Remove this resource' }),
    ).toBeNull();
    expect(
      settings.queryByRole('button', { name: 'Discard this resource' }),
    ).toBeNull();

    expect(settings.queryByRole('button', { name: /Delete/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Delete image' }));
    await waitFor(() =>
      expect(blocksIn(onChange.mock.lastCall?.[0])).toEqual([]),
    );
  });

  it('show the chosen file by its name, flat in the field, without a second picture of it', async () => {
    const user = userEvent.setup();
    renderResourceEditor({
      resources: [
        {
          kind: 'image',
          id: 'image-1',
          name: 'Neighbourhood photo',
          source: `${'a'.repeat(64)}.png`,
          bytes: 'png-bytes',
        },
      ],
      children: <StageBlock />,
    });

    await openSettings(user);
    const dialog = await screen.findByRole('group', {
      name: 'Image settings',
    });
    const settings = within(dialog);
    expect(
      await settings.findByRole('heading', { name: 'Neighbourhood photo' }),
    ).toBeInTheDocument();
    // No band for a picture of the file (`ResourcePreviewBand` draws its
    // thumbnail band at least `min-h-40` tall), and no card of its own
    // (`Surface` as an article) inside the frame of the field.
    expect(dialog.querySelector('.min-h-40')).toBeNull();
    expect(dialog.querySelector('article')).toBeNull();
    expect(
      settings.getByRole('button', { name: 'Change the image' }),
    ).toBeInTheDocument();
  });
});
