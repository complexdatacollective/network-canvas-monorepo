import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import type { CustomShapes } from '../codebook/customShapes.ts';
import { ResourceClientProvider } from '../resources/client.tsx';
import { ProtocolWithShapeImages } from '../testing/ProtocolWithShapeImages.tsx';
import AddCustomShapeDialog, {
  type AddCustomShapeDialogProps,
} from './AddCustomShapeDialog.tsx';

const ONE_SHAPE: CustomShapes = {
  home: { name: 'Home', asset: 'home-image' },
};

/** The dialog without `finalFocus`, whose type Storybook's controls cannot name. */
function AddShape(props: Omit<AddCustomShapeDialogProps, 'finalFocus'>) {
  return <AddCustomShapeDialog {...props} />;
}

const meta = {
  title: 'Protocol Builder/Fields/Add custom shape dialog',
  component: AddShape,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Adds a custom shape to a node type in two steps: choose an SVG image that is already in the protocol, or import a new SVG file, and then name the shape.',
      },
    },
  },
  args: {
    open: true,
    shapes: undefined,
    nodeColor: 'node-color-seq-4',
    onAdd: fn(),
    onExisting: fn(),
    onClose: fn(),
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
} satisfies Meta<typeof AddShape>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The first step: the images already in the protocol, and the importer. */
export const ChoosingAnImage: Story = {
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add a custom shape' }),
    );

    const school = await dialog.findByRole('button', { name: 'school.svg' });
    // The popup starts its opening transition at opacity 0, and a busy runner
    // can read it before the first frame of that transition.
    await waitFor(() => expect(school).toBeVisible());
    await expect(
      dialog.getByLabelText('Choose a file from your computer'),
    ).toBeInTheDocument();
  },
};

/** The second step: the name defaults to the file name and can be changed. */
export const NamingTheShape: Story = {
  play: async ({ args }) => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add a custom shape' }),
    );
    await userEvent.click(
      await dialog.findByRole('button', { name: 'school.svg' }),
    );

    const name = await dialog.findByRole('textbox', { name: /Shape name/ });
    await expect(name).toHaveValue('school');
    await userEvent.clear(name);
    await userEvent.type(name, 'Place of study');
    await userEvent.click(dialog.getByRole('button', { name: 'Add shape' }));

    await expect(args.onAdd).toHaveBeenCalledWith({
      name: 'Place of study',
      asset: 'school-image',
    });
  },
};

/** An image that already draws one of the type's shapes chooses that shape. */
export const ImageAlreadyUsed: Story = {
  args: { shapes: ONE_SHAPE },
  play: async ({ args }) => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add a custom shape' }),
    );
    await userEvent.click(
      await dialog.findByRole('button', { name: 'home.svg' }),
    );

    await waitFor(() => expect(args.onExisting).toHaveBeenCalledWith('home'));
    await expect(args.onAdd).not.toHaveBeenCalled();
  },
};
