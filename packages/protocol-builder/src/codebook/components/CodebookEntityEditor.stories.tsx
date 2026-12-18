import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import NodeLabelField from '../../fields/NodeLabelField.tsx';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { buttonPaint, TRANSPARENT } from '../../testing/buttonPaint.ts';
import { ProtocolWithShapeImages } from '../../testing/ProtocolWithShapeImages.tsx';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';
import { NodeLabelFieldProvider } from '../nodeLabelFieldSlot.ts';
import CodebookEntityEditor, {
  type EdgeTypeEditing,
} from './CodebookEntityEditor.tsx';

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

const KNOWS_ID = testTypeId('knows');

const NODE_TYPES = [
  { id: PERSON_ID, name: 'Person' },
  { id: PLACE_ID, name: 'Place' },
];

/** An edge type that runs from a person to a place, or between two people. */
const DIRECTED_KNOWS: SectionDoc = {
  name: 'Knows',
  color: 'edge-color-seq-1',
  directed: true,
  endpointRules: [
    { sourceType: PERSON_ID, targetType: PLACE_ID },
    { sourceType: PLACE_ID, targetType: PERSON_ID },
    { sourceType: PERSON_ID, targetType: PERSON_ID },
  ],
};

const UNDIRECTED_KNOWS: SectionDoc = {
  name: 'Knows',
  color: 'edge-color-seq-1',
  endpointRules: [{ sourceType: PERSON_ID, targetType: PLACE_ID }],
};

const UNUSED: EdgeTypeEditing = { nodeTypes: NODE_TYPES, stagesUsing: [] };

const USED_BY_STAGES: EdgeTypeEditing = {
  nodeTypes: NODE_TYPES,
  stagesUsing: [
    { id: 'stage-1', name: 'Who knows whom', losesFocalRoles: false },
    { id: 'stage-2', name: 'Places people know', losesFocalRoles: true },
  ],
};

function EdgeTypeEditor({
  draft,
  edgeType,
  sessionKey,
}: Readonly<{
  draft: SectionDoc;
  edgeType: EdgeTypeEditing;
  sessionKey: string;
}>) {
  return (
    <DialogProvider>
      <CodebookEntityEditor
        mode="update"
        sessionKey={sessionKey}
        dialog={{ title: 'Edit this edge type', open: true }}
        subject={{ entity: 'edge', type: KNOWS_ID }}
        initialDraft={draft}
        authoritativeDocument={draft}
        existingEntityNames={[]}
        edgeType={edgeType}
        onCancel={() => undefined}
        onSubmit={() =>
          Promise.resolve({
            status: 'refused' as const,
            message: codebookRefusalMessage({ kind: 'unreachable' }),
            refusal: { kind: 'unreachable' } as const,
          })
        }
      />
    </DialogProvider>
  );
}

/**
 * A directed edge type with allowed connections: each row reads "From" and
 * "To", because the order of the two node types decides which way edges go.
 */
export const DirectedEdgeTypeWithConnections: Story = {
  render: () => (
    <EdgeTypeEditor
      draft={DIRECTED_KNOWS}
      edgeType={UNUSED}
      sessionKey="storybook-knows-directed-1"
    />
  ),
  play: async () => {
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );
    await expect(
      editor.getByRole('switch', { name: 'Directed' }),
    ).toBeChecked();
    await expect(
      editor.getAllByRole('combobox', { name: 'From' }),
    ).toHaveLength(3);
    await expect(editor.getAllByRole('combobox', { name: 'To' })).toHaveLength(
      3,
    );
  },
};

/**
 * An undirected edge type: rows read "Between" and "and". A row naming the
 * same two node types as an earlier one, in either order, is marked at once.
 */
export const UndirectedEdgeTypeWithConnections: Story = {
  render: () => (
    <EdgeTypeEditor
      draft={UNDIRECTED_KNOWS}
      edgeType={UNUSED}
      sessionKey="storybook-knows-undirected-1"
    />
  ),
  play: async () => {
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );
    await expect(
      editor.getByRole('switch', { name: 'Directed' }),
    ).not.toBeChecked();
    await userEvent.click(
      editor.getByRole('button', { name: 'Add connection' }),
    );
    const between = editor.getAllByRole('combobox', { name: 'Between' });
    const and = editor.getAllByRole('combobox', { name: 'and' });
    const [, source] = between;
    const [, target] = and;
    if (source === undefined || target === undefined) {
      throw new Error('expected a second connection row');
    }
    await userEvent.selectOptions(source, PLACE_ID);
    await userEvent.selectOptions(target, PERSON_ID);
    await expect(
      editor.getByText(
        'This connection is already listed. For an undirected edge type, the order of the two node types does not matter.',
      ),
    ).toBeVisible();
  },
};

/**
 * Making a directed type that stages use undirected: the confirmation lists
 * each stage and what changes in it, and says which connections will merge.
 */
export const ConfirmingADirectionChange: Story = {
  render: () => (
    <EdgeTypeEditor
      draft={DIRECTED_KNOWS}
      edgeType={USED_BY_STAGES}
      sessionKey="storybook-knows-confirm-1"
    />
  ),
  play: async () => {
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );
    await userEvent.click(editor.getByRole('switch', { name: 'Directed' }));

    const confirmation = within(
      await screen.findByRole('dialog', {
        name: 'Make this edge type undirected?',
      }),
    );
    await expect(
      confirmation.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual([
      'Who knows whom: edges will have no direction.',
      'Places people know: edges will have no direction, and the focal role set on its prompts will be removed.',
    ]);
    await expect(
      confirmation.getByText(
        'One allowed connection names the same two node types as an earlier one and will be removed. The first of each pair is kept.',
      ),
    ).toBeVisible();
    await expect(
      confirmation.getByRole('button', { name: 'Make undirected' }),
    ).toBeVisible();
  },
};
