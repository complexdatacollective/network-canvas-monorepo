import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Redacted } from 'effect';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { parseNodeShapeSvg } from '@codaco/fresco-ui/node/nodeShapeSvg';
import type { NodeShapeReference } from '@codaco/protocol-validation';

import {
  type CustomShapes,
  customShapeUsage,
} from '../../codebook/customShapes.ts';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import { ResourceClientProvider } from '../../resources/client.tsx';
import {
  type CommittedResource,
  createResourceHost,
  withResourceProcedures,
} from '../../resources/components/__tests__/resourceHost.ts';
import NodeShapeField from '../NodeShapeField.tsx';

const HOME_SVG =
  '<svg viewBox="0 0 100 100"><path d="M10 50 L50 10 L90 50 V90 H10 Z" fill="#e04f6d"/><rect id="label-area" x="20" y="55" width="60" height="30" fill="#ffffff"/></svg>';

const CHOOSE_FILE = 'Choose a file from your computer';

const STORED: readonly CommittedResource[] = [
  {
    id: 'stored-home',
    kind: 'image',
    name: 'Stored home',
    source: 'stored-home.svg',
    bytes: HOME_SVG,
  },
  {
    id: 'stored-school',
    kind: 'image',
    name: 'Stored school',
    source: 'stored-school.svg',
    bytes: HOME_SVG,
  },
  {
    id: 'stored-broken',
    kind: 'image',
    name: 'Broken drawing',
    source: 'stored-broken.svg',
    bytes: '<svg><circle r="2"/></svg>',
  },
  {
    id: 'stored-photo',
    kind: 'image',
    name: 'Photo',
    source: 'stored-photo.png',
    bytes: 'not really a png',
  },
];

const svgFile = (name: string, source: string) =>
  new File([source], name, { type: 'image/svg+xml' });

type FieldState = Readonly<{
  shapes: CustomShapes | undefined;
  defaultShape: NodeShapeReference | undefined;
}>;

function Harness({
  initial,
  onState,
}: Readonly<{
  initial: FieldState;
  onState: (state: FieldState) => void;
}>) {
  const [state, setState] = useState(initial);
  // Closing and reopening the node type editor gives the field a new instance
  // within the same edit.
  const [instance, setInstance] = useState(0);
  const update = (next: FieldState) => {
    setState(next);
    onState(next);
  };
  return (
    <>
      <button type="button" onClick={() => setInstance((count) => count + 1)}>
        Reopen the node type
      </button>
      <NodeShapeField
        key={instance}
        name="shape"
        aria-label="Shape"
        customShapes={state.shapes}
        usage={customShapeUsage(state.defaultShape, undefined)}
        value={state.defaultShape}
        onChange={(defaultShape) => update({ ...state, defaultShape })}
        onCustomShapesChange={(shapes, selected) =>
          update({ shapes, defaultShape: selected ?? state.defaultShape })
        }
      />
    </>
  );
}

const renderField = (initial: Partial<FieldState> = {}) => {
  const host = createResourceHost({ resources: STORED });
  const states: FieldState[] = [];
  const stagedBytes: string[] = [];
  const discarded: string[] = [];
  const adapter = withResourceProcedures(host, {
    stage: (input) => {
      if (input.request.kind === 'content') {
        stagedBytes.push(
          new TextDecoder().decode(Redacted.value(input.request.bytes)),
        );
      }
      return host.adapter.rpcCall('ResourcesStage', input);
    },
    discard: (input) => {
      if (input.resourceId !== undefined) discarded.push(input.resourceId);
      return host.adapter.rpcCall('ResourcesDiscard', input);
    },
  });
  render(
    <DialogProvider>
      <ProtocolBuilder adapter={adapter} protocolId={host.protocolId}>
        <ResourceClientProvider>
          <Harness
            initial={{
              shapes: initial.shapes,
              defaultShape: initial.defaultShape ?? 'circle',
            }}
            onState={(state) => states.push(state)}
          />
        </ResourceClientProvider>
      </ProtocolBuilder>
    </DialogProvider>,
  );
  return { states, stagedBytes, discarded };
};

const openAddDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Add custom shape' }));
  return screen.findByRole('dialog', { name: 'Add a custom shape' });
};

const openEditDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Edit custom shapes' }));
  return screen.findByRole('dialog', { name: 'Edit custom shapes' });
};

describe('NodeShapeField', () => {
  it('imports an SVG file, names the shape after it, and chooses it as the default', async () => {
    const user = userEvent.setup();
    const { states, stagedBytes } = renderField();

    const dialog = await openAddDialog(user);
    await user.upload(
      within(dialog).getByLabelText(CHOOSE_FILE),
      svgFile(
        'home.svg',
        HOME_SVG.replace('<path', '<script>alert(1)</script><path'),
      ),
    );
    const name = await within(dialog).findByLabelText(/Shape name/);
    expect(name).toHaveValue('home');
    expect(states).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Add shape' }));

    await waitFor(() => expect(states).toHaveLength(1));
    const [shapeId, shape] = Object.entries(states[0]?.shapes ?? {})[0] ?? [];
    expect(shape?.name).toBe('home');
    expect(states[0]?.defaultShape).toBe(`custom:${shapeId}`);
    expect(
      await screen.findByText(
        'Added the shape home, and chose it as the default shape.',
      ),
    ).toBeInTheDocument();

    expect(stagedBytes).toHaveLength(1);
    expect(stagedBytes[0]).not.toContain('script');
    expect(parseNodeShapeSvg(stagedBytes[0] ?? '').issues).toEqual([]);
  });

  it('refuses a file that is not an SVG and changes nothing', async () => {
    const user = userEvent.setup();
    const { states, stagedBytes } = renderField();

    const dialog = await openAddDialog(user);
    await user.upload(
      within(dialog).getByLabelText(CHOOSE_FILE),
      svgFile('notes.svg', 'just some words'),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '"notes.svg" is not an SVG image.',
    );
    expect(states).toEqual([]);
    expect(stagedBytes).toEqual([]);
  });

  it('offers only SVG images, and adds a stored one under the name typed', async () => {
    const user = userEvent.setup();
    const { states } = renderField();

    const dialog = await openAddDialog(user);
    await within(dialog).findByRole('button', { name: 'Stored home' });
    expect(
      within(dialog).queryByRole('button', { name: 'Photo' }),
    ).not.toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: 'Stored home' }),
    );

    const name = await within(dialog).findByLabelText(/Shape name/);
    await user.clear(name);
    await user.type(name, 'House{Enter}');

    await waitFor(() =>
      expect(Object.values(states.at(-1)?.shapes ?? {})).toEqual([
        { name: 'House', asset: 'stored-home' },
      ]),
    );
  });

  it('refuses a name that another shape already has', async () => {
    const user = userEvent.setup();
    const { states } = renderField({
      shapes: { a: { name: 'Home', asset: 'stored-home' } },
    });

    const dialog = await openAddDialog(user);
    await user.click(
      await within(dialog).findByRole('button', { name: 'Stored school' }),
    );
    const name = await within(dialog).findByLabelText(/Shape name/);
    await user.clear(name);
    await user.type(name, 'home');
    await user.click(within(dialog).getByRole('button', { name: 'Add shape' }));

    expect(
      await within(dialog).findByText(
        'Another shape of this node type is already named "home".',
      ),
    ).toBeInTheDocument();
    expect(states).toEqual([]);
  });

  it('chooses the existing shape, rather than adding a copy, for an image that is already one', async () => {
    const user = userEvent.setup();
    const { states } = renderField({
      shapes: { a: { name: 'Home', asset: 'stored-home' } },
    });

    const dialog = await openAddDialog(user);
    await user.click(
      await within(dialog).findByRole('button', { name: 'Stored home' }),
    );

    await waitFor(() =>
      expect(states.at(-1)).toEqual({
        shapes: { a: { name: 'Home', asset: 'stored-home' } },
        defaultShape: 'custom:a',
      }),
    );
    expect(
      await screen.findByText(
        'This image is already used by the shape Home, so no shape was added. Home is now the default shape.',
      ),
    ).toBeInTheDocument();
  });

  it('discards an image it imported when the dialog is cancelled', async () => {
    const user = userEvent.setup();
    const { states, discarded } = renderField();

    const dialog = await openAddDialog(user);
    await user.upload(
      within(dialog).getByLabelText(CHOOSE_FILE),
      svgFile('home.svg', HOME_SVG),
    );
    await within(dialog).findByLabelText(/Shape name/);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByText('Discard your changes?'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));

    await waitFor(() => expect(discarded).toHaveLength(1));
    expect(states).toEqual([]);
  });

  it('offers to edit custom shapes only once the type has some', () => {
    renderField();
    expect(
      screen.queryByRole('button', { name: 'Edit custom shapes' }),
    ).not.toBeInTheDocument();
  });

  it('renames a shape as its name is typed, refusing a name that another shape has', async () => {
    const user = userEvent.setup();
    const { states } = renderField({
      shapes: {
        a: { name: 'Home', asset: 'stored-home' },
        b: { name: 'School', asset: 'stored-school' },
      },
    });

    const dialog = await openEditDialog(user);
    const name = within(dialog).getByDisplayValue('School');
    await user.clear(name);
    await user.type(name, 'home');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(
      within(dialog).getByText(
        'Another shape of this node type is already named "home".',
      ),
    ).toBeInTheDocument();
    expect(
      states.some(({ shapes }) => shapes?.b?.name.toLowerCase() === 'home'),
    ).toBe(false);

    await user.clear(name);
    await user.type(name, 'College');
    await waitFor(() =>
      expect(states.at(-1)?.shapes).toEqual({
        a: { name: 'Home', asset: 'stored-home' },
        b: { name: 'College', asset: 'stored-school' },
      }),
    );
  });

  it('deletes a shape after confirmation, and will not delete one in use', async () => {
    const user = userEvent.setup();
    const { states, discarded } = renderField({
      shapes: {
        a: { name: 'Home', asset: 'stored-home' },
        b: { name: 'School', asset: 'stored-school' },
      },
      defaultShape: 'custom:a',
    });

    const dialog = await openEditDialog(user);
    const deleteHome = within(dialog).getByRole('button', {
      name: 'Delete shape Home',
    });
    expect(deleteHome).toHaveAttribute('aria-disabled', 'true');
    expect(deleteHome).toHaveAccessibleDescription(
      'This shape is the default shape, so it cannot be deleted. Choose another default shape first.',
    );
    await user.click(deleteHome);
    expect(
      screen.queryByRole('dialog', { name: 'Delete this shape?' }),
    ).not.toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Delete shape School' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete this shape?',
    });
    expect(confirm).toHaveTextContent(
      'The shape ‘School’ will be deleted. The SVG image will also be deleted from the resources of this protocol, unless it is used elsewhere.',
    );
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete shape' }),
    );

    await waitFor(() =>
      expect(states.at(-1)?.shapes).toEqual({
        a: { name: 'Home', asset: 'stored-home' },
      }),
    );
    // A committed image is deleted by the host when the node type is saved,
    // not by the field.
    expect(discarded).toEqual([]);
  });

  it('discards an image imported in this edit when its shape is deleted', async () => {
    const user = userEvent.setup();
    const { states, discarded } = renderField();

    const addDialog = await openAddDialog(user);
    await user.upload(
      within(addDialog).getByLabelText(CHOOSE_FILE),
      svgFile('home.svg', HOME_SVG),
    );
    await within(addDialog).findByLabelText(/Shape name/);
    await user.click(
      within(addDialog).getByRole('button', { name: 'Add shape' }),
    );
    await waitFor(() => expect(states).toHaveLength(1));
    const asset = Object.values(states[0]?.shapes ?? {})[0]?.asset;

    await user.click(screen.getByRole('radio', { name: /circle/i }));
    const dialog = await openEditDialog(user);
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete shape home' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete this shape?',
    });
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete shape' }),
    );

    await waitFor(() => expect(discarded).toEqual([asset]));
    expect(states.at(-1)?.shapes).toBeUndefined();
  });

  it('keeps an image imported before the node type was reopened, which the earlier draft still uses', async () => {
    const user = userEvent.setup();
    const { states, discarded } = renderField();

    const addDialog = await openAddDialog(user);
    await user.upload(
      within(addDialog).getByLabelText(CHOOSE_FILE),
      svgFile('home.svg', HOME_SVG),
    );
    await within(addDialog).findByLabelText(/Shape name/);
    await user.click(
      within(addDialog).getByRole('button', { name: 'Add shape' }),
    );
    await waitFor(() => expect(states).toHaveLength(1));
    const asset = Object.values(states[0]?.shapes ?? {})[0]?.asset;

    await user.click(
      screen.getByRole('button', { name: 'Reopen the node type' }),
    );
    await user.click(screen.getByRole('radio', { name: /circle/i }));
    const dialog = await openEditDialog(user);
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete shape home' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete this shape?',
    });
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete shape' }),
    );

    // Cancelling this editor would put the earlier draft back, shape and all,
    // so the stage's save decides whether the image is still used.
    await waitFor(() => expect(states.at(-1)?.shapes).toBeUndefined());
    expect(asset).toBeDefined();
    expect(discarded).toEqual([]);
  });
});
