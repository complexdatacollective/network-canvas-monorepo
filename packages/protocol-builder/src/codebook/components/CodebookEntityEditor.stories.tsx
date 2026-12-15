import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import NodeLabelField from '../../fields/NodeLabelField.tsx';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { buttonPaint, TRANSPARENT } from '../../testing/buttonPaint.ts';
import { ProtocolWithShapeImages } from '../../testing/ProtocolWithShapeImages.tsx';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';
import { NodeLabelFieldProvider } from '../nodeLabelFieldSlot.ts';
import CodebookEntityEditor from './CodebookEntityEditor.tsx';

const PERSON_ID = testTypeId('person');
const PLACE_ID = testTypeId('place');
const NAME_ID = testVariableId('name');
const ETHNICITY_ID = testVariableId('ethnicity');

const PERSON: SectionDoc = {
  name: 'Person',
  color: 'node-color-seq-1',
  icon: 'add-a-person',
  shape: { default: 'circle' },
  variables: {
    [NAME_ID]: {
      name: 'Name',
      type: 'text',
      component: 'Text',
    },
    [ETHNICITY_ID]: {
      name: 'Ethnicity',
      type: 'categorical',
      component: 'CheckboxGroup',
      options: [
        { id: testId('option/asian'), label: { en: 'Asian' }, value: 'asian' },
        { id: testId('option/white'), label: { en: 'White' }, value: 'white' },
      ],
    },
  },
};

/** The type as the protocol's codebook holds it, for a label to be written against. */
const PERSON_NODE = {
  name: 'Person',
  color: 'node-color-seq-1',
  icon: 'add-a-person',
  shape: { default: 'circle' },
  variables: {
    [NAME_ID]: { name: 'Name', type: 'text', component: 'Text' },
  },
} as const;

/** The same type, already drawing itself from one of its own attributes. */
const PERSON_WITH_SHAPE_MAPPING: SectionDoc = {
  ...PERSON,
  shape: {
    default: 'circle',
    dynamic: {
      variable: ETHNICITY_ID,
      type: 'discrete',
      map: [{ value: 'asian', shape: 'square' }],
    },
  },
};

/** A type that draws itself with the researcher's own SVG shapes. */
const PLACE_WITH_CUSTOM_SHAPES: SectionDoc = {
  ...PERSON,
  name: 'Place',
  customShapes: {
    home: { name: 'Home', asset: 'home-image' },
    school: { name: 'School', asset: 'school-image' },
  },
  shape: {
    default: 'custom:home',
    dynamic: {
      variable: ETHNICITY_ID,
      type: 'discrete',
      map: [{ value: 'asian', shape: 'custom:school' }],
    },
  },
};

function ExistingNodeEditor() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <CodebookEntityEditor
        mode="update"
        sessionKey="storybook-person-open-1"
        subject={{ entity: 'node', type: PERSON_ID }}
        initialDraft={PERSON}
        authoritativeDocument={PERSON}
        existingEntityNames={['Place']}
        // Present so the pair of footer buttons is the pair a researcher meets.
        onCancel={() => undefined}
        // Storybook has no host to save to, so every save is refused — which
        // is also what puts the refusal alert on screen to look at.
        onSubmit={() =>
          Promise.resolve({
            status: 'refused' as const,
            message: codebookRefusalMessage({ kind: 'unreachable' }),
            refusal: { kind: 'unreachable' } as const,
          })
        }
      />
    </main>
  );
}

const meta = {
  title: 'Protocol Builder/Codebook/Entity editor',
  component: ExistingNodeEditor,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <ProtocolWithShapeImages>
        <ProtocolLocalizationProvider
          localization={{ defaultLocale: 'en', locales: ['en'] }}
        >
          <NodeLabelFieldProvider value={NodeLabelField}>
            <Story />
          </NodeLabelFieldProvider>
        </ProtocolLocalizationProvider>
      </ProtocolWithShapeImages>
    ),
  ],
} satisfies Meta<typeof ExistingNodeEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ExistingNode: Story = {
  /**
   * Architect's dialog footer is a filled `color="default"` cancel beside a
   * filled `color="primary"` submit (`DialogForm.tsx:166,173`). The package
   * drew cancel as a hollow outline button, which is a style Architect has
   * nowhere — so the two controls read as different kinds of thing.
   */
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const cancelButton = canvas.getByRole('button', { name: 'Cancel' });
    const cancel = buttonPaint(cancelButton);
    // A default button writes in the text colour of the footer it sits in.
    await expect(getComputedStyle(cancelButton).color).toBe(
      getComputedStyle(cancelButton.parentElement ?? canvasElement).color,
    );
    await expect(cancel.background).not.toBe(TRANSPARENT);
    await expect(cancel.borderWidth).toBe('0px');

    const submit = buttonPaint(
      canvas.getByRole('button', { name: 'Save entity' }),
    );
    await expect(submit.colour).toBe(submit.token('primary'));
    await expect(submit.background).not.toBe(TRANSPARENT);
    await expect(submit.borderWidth).toBe('0px');

    // The two are told apart by colour, which is the whole convention.
    await expect(cancel.background).not.toBe(submit.background);
  },
};

/**
 * The surface a researcher actually meets: the editor inside the dialog its
 * trigger opened, with Architect's topic sections and no heading
 * restating the title above them, and with the two controls that commit it in
 * the dialog's own footer.
 */
export const InADialog: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-person-dialog-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PERSON_ID }}
      initialDraft={PERSON}
      authoritativeDocument={PERSON}
      existingEntityNames={['Place']}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'unreachable' }),
          refusal: { kind: 'unreachable' } as const,
        })
      }
    />
  ),
  play: async () => {
    const dialog = await screen.findByRole('dialog');

    await expect(
      within(dialog)
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual([
      'Edit this node type',
      'Type identity',
      'Node appearance',
      'Map attribute to shape',
    ]);

    // The dialog's own footer, which is what pins Cancel to the left of the
    // row: a control rendered anywhere else in here is part of the form.
    const footer = dialog.querySelector('footer');
    if (footer === null) throw new Error('expected a dialog footer');
    await expect(
      within(footer)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Cancel', 'Save entity']);
  },
};

/**
 * A node type whose shape follows one of its attributes — Architect's shape
 * mapping, inside the "Node appearance" group. Opened on a mapping that is
 * already configured, which is the state a reviewer cannot reach by looking at
 * a fresh type.
 */
export const WithAShapeMapping: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-person-mapping-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PERSON_ID }}
      initialDraft={PERSON_WITH_SHAPE_MAPPING}
      authoritativeDocument={PERSON_WITH_SHAPE_MAPPING}
      existingEntityNames={['Place']}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'unreachable' }),
          refusal: { kind: 'unreachable' } as const,
        })
      }
    />
  ),
  play: async () => {
    const dialog = within(await screen.findByRole('dialog'));

    await expect(
      dialog.getByRole('switch', { name: 'Map attribute to shape' }),
    ).toBeChecked();
    await expect(
      within(dialog.getByRole('radiogroup', { name: 'Asian' })).getByRole(
        'radio',
        { name: 'Select shape Square' },
      ),
    ).toHaveAttribute('aria-checked', 'true');
    // The other answer has no shape of its own yet, which the editor says
    // rather than leaving the researcher to notice.
    await expect(
      dialog.getByRole('radiogroup', { name: 'White' }),
    ).toHaveAccessibleDescription('Uses the default shape');
  },
};

/**
 * A node type with its own shapes: each is offered in the default picker and
 * in every mapping row after the built-in shapes. "Edit custom shapes" lists
 * them, and a shape cannot be deleted while the type still uses it.
 */
export const WithCustomShapes: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-place-custom-shapes-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PLACE_ID }}
      initialDraft={PLACE_WITH_CUSTOM_SHAPES}
      authoritativeDocument={PLACE_WITH_CUSTOM_SHAPES}
      existingEntityNames={['Person']}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'unreachable' }),
          refusal: { kind: 'unreachable' } as const,
        })
      }
    />
  ),
  play: async () => {
    const dialog = within(await screen.findByRole('dialog'));

    await expect(
      within(dialog.getByRole('radiogroup', { name: /^Shape/ })).getByRole(
        'radio',
        { name: 'Select shape Home' },
      ),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      within(dialog.getByRole('radiogroup', { name: 'Asian' })).getByRole(
        'radio',
        { name: 'Select shape School' },
      ),
    ).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(
      dialog.getByRole('button', { name: 'Edit custom shapes' }),
    );
    const list = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );
    await expect(
      list.getByRole('button', { name: 'Delete shape Home' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(
      list.getByRole('button', { name: 'Delete shape School' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

/** The same type, with a third shape that nothing uses yet. */
const PLACE_WITH_AN_UNUSED_SHAPE: SectionDoc = {
  ...PLACE_WITH_CUSTOM_SHAPES,
  customShapes: {
    home: { name: 'Home', asset: 'home-image' },
    school: { name: 'School', asset: 'school-image' },
    cabin: { name: 'Cabin', asset: 'home-image' },
  },
};

/**
 * Editing the custom shapes: a shape is renamed in place, and deleting one
 * asks first, because saving the node type also deletes its image from the
 * protocol unless something else uses it.
 */
export const EditingCustomShapes: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-place-edit-shapes-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PLACE_ID }}
      initialDraft={PLACE_WITH_AN_UNUSED_SHAPE}
      authoritativeDocument={PLACE_WITH_AN_UNUSED_SHAPE}
      existingEntityNames={['Person']}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'unreachable' }),
          refusal: { kind: 'unreachable' } as const,
        })
      }
    />
  ),
  play: async () => {
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this node type' }),
    );
    await userEvent.click(
      editor.getByRole('button', { name: 'Edit custom shapes' }),
    );
    const list = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );

    const name = list.getByDisplayValue('Cabin');
    await userEvent.clear(name);
    await userEvent.type(name, 'Cottage');
    await expect(
      await list.findByRole('button', { name: 'Delete shape Cottage' }),
    ).toBeVisible();

    await userEvent.click(
      list.getByRole('button', { name: 'Delete shape Cottage' }),
    );
    const confirm = within(
      await screen.findByRole('dialog', { name: 'Delete this shape?' }),
    );
    await userEvent.click(
      confirm.getByRole('button', { name: 'Delete shape' }),
    );
    await expect(
      list.queryByRole('button', { name: 'Delete shape Cottage' }),
    ).not.toBeInTheDocument();
  },
};

/**
 * A save refused because the image behind one custom shape has gone: the
 * refusal is shown under the shape field and names the shape, and focus moves
 * to that field.
 */
export const ShapeImageUnavailable: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-place-image-unavailable-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PLACE_ID }}
      initialDraft={PLACE_WITH_CUSTOM_SHAPES}
      authoritativeDocument={PLACE_WITH_CUSTOM_SHAPES}
      existingEntityNames={['Person']}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'promotionFailed' }),
          refusal: {
            kind: 'promotionFailed',
            resourceId: 'school-image',
          } as const,
        })
      }
    />
  ),
  play: async () => {
    const dialog = within(await screen.findByRole('dialog'));

    await userEvent.type(
      dialog.getByRole('textbox', { name: /Node type name/ }),
      ' (changed)',
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Save entity' }));

    await expect(
      await dialog.findByText(
        'The image for the shape "School" is no longer available. Delete this shape and add it again.',
      ),
    ).toBeVisible();
  },
};

/**
 * Adding a shape: the "Add custom shape" tile opens a dialog where the
 * researcher imports an SVG file or chooses an SVG image that the protocol
 * already contains, then names the shape. The new shape becomes the default.
 */
export const AddingAShape: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-person-add-shape-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PERSON_ID }}
      initialDraft={PERSON}
      authoritativeDocument={PERSON}
      existingEntityNames={['Place']}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'unreachable' }),
          refusal: { kind: 'unreachable' } as const,
        })
      }
    />
  ),
  play: async () => {
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this node type' }),
    );
    await userEvent.click(
      editor.getByRole('button', { name: 'Add custom shape' }),
    );

    const adding = within(
      await screen.findByRole('dialog', { name: 'Add a custom shape' }),
    );
    await expect(
      adding.getByText('Import a shape from an SVG file'),
    ).toBeVisible();
    await userEvent.click(
      await adding.findByRole('button', { name: 'school.svg' }),
    );
    await expect(await adding.findByDisplayValue('school')).toBeVisible();
    await userEvent.click(adding.getByRole('button', { name: 'Add shape' }));

    await expect(
      await within(
        editor.getByRole('radiogroup', { name: /^Shape/ }),
      ).findByRole('radio', { name: 'Select shape school' }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      editor.getByRole('button', { name: 'Edit custom shapes' }),
    ).toBeVisible();
  },
};

/** The same type, labelling its own nodes with one of their attributes. */
const PERSON_WITH_DYNAMIC_LABEL: SectionDoc = {
  ...PERSON,
  dynamicLabel: {
    text: {
      en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NAME_ID })}} 🙂`,
    },
  },
};

/**
 * A node type that writes its own label: the Dynamic label section, switched
 * on, between the appearance and the icon. Opened on a label already written,
 * which is the state a reviewer cannot reach by looking at a fresh type.
 */
export const WithADynamicLabel: Story = {
  render: () => (
    <CodebookEntityEditor
      mode="update"
      sessionKey="storybook-person-label-1"
      dialog={{ title: 'Edit this node type', open: true }}
      subject={{ entity: 'node', type: PERSON_ID }}
      initialDraft={PERSON_WITH_DYNAMIC_LABEL}
      authoritativeDocument={PERSON_WITH_DYNAMIC_LABEL}
      existingEntityNames={['Place']}
      codebook={{ node: { [PERSON_ID]: PERSON_NODE } }}
      onCancel={() => undefined}
      onSubmit={() =>
        Promise.resolve({
          status: 'refused' as const,
          message: codebookRefusalMessage({ kind: 'unreachable' }),
          refusal: { kind: 'unreachable' } as const,
        })
      }
    />
  ),
  play: async () => {
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this node type' }),
    );
    await expect(
      editor.getByRole('switch', { name: 'Dynamic label' }),
    ).toBeChecked();
    // The label as it is stored: the attribute it shows, then its emoji.
    const label = await editor.findByRole('textbox', { name: /^Label/ });
    await expect(label).toHaveTextContent(/Name/);
    await expect(label).toHaveTextContent('🙂');

    // Switched off, the label's field goes with it.
    await userEvent.click(
      editor.getByRole('switch', { name: 'Dynamic label' }),
    );
    await expect(
      editor.queryByRole('textbox', { name: /^Label/ }),
    ).not.toBeInTheDocument();
  },
};
