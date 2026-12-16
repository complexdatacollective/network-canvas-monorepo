import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { RichTextAssetBlockViewProps } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { assetBlockAttributes } from '@codaco/fresco-ui/testing/assetBlock';

import { renderResourceEditor } from '../../../resources/components/__tests__/renderResourceEditor.tsx';
import { withResourceProcedures } from '../../../resources/components/__tests__/resourceHost.ts';
import { useStageAssetBlocks } from '../StageAssetBlocks.tsx';

const HOST_UNAVAILABLE = 'the resource host is temporarily unavailable';

/**
 * The block a stage editor draws for a file in its text, exactly as the
 * editor gets it from `useStageAssetBlocks`: its own view, with its own file
 * field, over the resources of the open edit.
 */
function StageBlock(
  props: Pick<RichTextAssetBlockViewProps, 'update' | 'remove'>,
) {
  const { assetBlocks } = useStageAssetBlocks(true);
  if (assetBlocks === undefined) return null;
  const { View } = assetBlocks;
  return (
    <View
      attributes={assetBlockAttributes({ assetId: 'image-1' })}
      selected
      hovered={false}
      editable
      active
      resizeHandle={null}
      resizing={undefined}
      returnToText={vi.fn()}
      selectKeepingFocus={vi.fn()}
      {...props}
    />
  );
}

describe('the settings of a file block in a stage editor', () => {
  it("leave the block's Delete, in its tab, as the only way to take the file away", async () => {
    const user = userEvent.setup();
    const remove = vi.fn<RichTextAssetBlockViewProps['remove']>();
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
      children: <StageBlock update={vi.fn()} remove={remove} />,
    });

    await user.click(
      await screen.findByRole('button', { name: 'Image settings' }),
    );
    const settings = within(
      await screen.findByRole('dialog', { name: 'Image settings' }),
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
    expect(remove).toHaveBeenCalledOnce();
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
      children: <StageBlock update={vi.fn()} remove={vi.fn()} />,
    });

    await user.click(
      await screen.findByRole('button', { name: 'Image settings' }),
    );
    const dialog = await screen.findByRole('dialog', {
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
