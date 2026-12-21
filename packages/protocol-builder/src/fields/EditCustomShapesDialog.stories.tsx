import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import type {
  CustomShapes,
  CustomShapeUsage,
} from '../codebook/customShapes.ts';
import { ResourceClientProvider } from '../resources/client.tsx';
import { ProtocolWithShapeImages } from '../testing/ProtocolWithShapeImages.tsx';
import EditCustomShapesDialog from './EditCustomShapesDialog.tsx';

const THREE_SHAPES: CustomShapes = {
  home: { name: 'Home', asset: 'home-image' },
  school: { name: 'School', asset: 'school-image' },
  cabin: { name: 'Cabin', asset: 'home-image' },
};

function CustomShapesList({
  initialShapes,
  usage,
  disabled = false,
  onImageReleased,
}: Readonly<{
  initialShapes: CustomShapes;
  usage: Readonly<Record<string, CustomShapeUsage>>;
  disabled?: boolean;
  onImageReleased: (asset: string) => void;
}>) {
  const [shapes, setShapes] = useState(initialShapes);
  return (
    <EditCustomShapesDialog
      open
      shapes={shapes}
      nodeColor="node-color-seq-4"
      usage={usage}
      disabled={disabled}
      onChange={setShapes}
      onImageReleased={onImageReleased}
      onAdded={() => {}}
      onExisting={() => {}}
      onClose={() => {}}
    />
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Edit custom shapes dialog',
  component: CustomShapesList,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The custom shapes of a node type, to rename or delete them or to add another. Each valid change to a name is saved at once. A shape that the type uses as its default shape or in its shape mapping cannot be deleted, and the tooltip on its delete button gives the reason.',
      },
    },
  },
  args: {
    initialShapes: THREE_SHAPES,
    usage: { home: 'default', school: 'mapping' },
    onImageReleased: fn(),
  },
  decorators: [
    (Story) => (
      <ProtocolWithShapeImages>
        <ResourceClientProvider>
          <Story />
        </ResourceClientProvider>
      </ProtocolWithShapeImages>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof CustomShapesList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Shapes in use cannot be deleted; the others can. */
export const ShapesInUse: Story = {
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );

    const deleteHome = dialog.getByRole('button', {
      name: 'Delete shape Home',
    });
    await expect(deleteHome).toHaveAttribute('aria-disabled', 'true');
    await expect(
      dialog.getByRole('button', { name: 'Delete shape School' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(
      dialog.getByRole('button', { name: 'Delete shape Cabin' }),
    ).not.toHaveAttribute('aria-disabled');

    await userEvent.hover(deleteHome);
    const tooltip = await screen.findByRole('tooltip', {
      name: 'This shape is the default shape. To delete it, choose another default shape.',
    });
    // The popup starts its opening transition at opacity 0, and a busy runner
    // can read it before the first frame of that transition.
    await waitFor(() => expect(tooltip).toBeVisible());
  },
};

/**
 * Renaming a shape as its name is typed, refusing a name that another shape
 * has. A rename left on a refused name keeps the name the shape had before.
 */
export const RenamingAShape: Story = {
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );

    const name = dialog.getByDisplayValue('Cabin');
    await userEvent.clear(name);
    await userEvent.type(name, 'Home');
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(
      dialog.getByRole('button', { name: 'Delete shape Cabin' }),
    ).toBeVisible();

    await userEvent.tab();
    await expect(name).toHaveValue('Cabin');
    await expect(name).toHaveAttribute('aria-invalid', 'false');

    await userEvent.clear(name);
    await userEvent.type(name, 'Cottage');
    await expect(name).toHaveAttribute('aria-invalid', 'false');
    await expect(
      await dialog.findByRole('button', { name: 'Delete shape Cottage' }),
    ).toBeVisible();
  },
};

/**
 * Deleting a shape asks first. Its image is still used by another shape, so it
 * is not given up.
 */
export const DeletingAShape: Story = {
  play: async ({ args }) => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );
    await userEvent.click(
      dialog.getByRole('button', { name: 'Delete shape Cabin' }),
    );

    const confirm = within(
      await screen.findByRole('dialog', { name: 'Delete this shape?' }),
    );
    await userEvent.click(
      confirm.getByRole('button', { name: 'Delete shape' }),
    );

    await waitFor(() =>
      expect(
        dialog.queryByRole('button', { name: 'Delete shape Cabin' }),
      ).toBeNull(),
    );
    await expect(dialog.queryByDisplayValue('Cabin')).toBeNull();
    await expect(args.onImageReleased).not.toHaveBeenCalled();
  },
};

/** A type that cannot be edited: the shapes are shown and nothing is offered. */
export const Locked: Story = {
  args: { disabled: true },
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );

    await expect(dialog.getByDisplayValue('Cabin')).toBeDisabled();

    await expect(
      dialog.getByRole('button', { name: 'Add custom shape' }),
    ).toBeDisabled();
    await expect(
      dialog.queryByRole('button', { name: 'Delete shape Cabin' }),
    ).toBeNull();
  },
};
