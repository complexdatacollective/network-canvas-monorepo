import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import type { ConnectionNodeType } from '../../fields/AllowedConnectionsField.tsx';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { buttonPaint, TRANSPARENT } from '../../testing/buttonPaint.ts';
import { chooseSelectOption } from '../../testing/chooseSelectOption.ts';
import { expectLevel } from '../../testing/layoutStories.ts';
import { ProtocolWithShapeImages } from '../../testing/ProtocolWithShapeImages.tsx';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';
import CodebookEntityEditor, {
  type EdgeTypeEditing,
} from './CodebookEntityEditor.tsx';

const PERSON_ID = testTypeId('person');
const PLACE_ID = testTypeId('place');
const NAME_ID = testVariableId('name');
const ETHNICITY_ID = testVariableId('ethnicity');

const PERSON: SectionDoc = withDefaultNodeLabel({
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
});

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

const MOOD_ID = testId('dynamic-attribute/mood');
const UNUSED_ID = testId('dynamic-attribute/unused');

/** A type whose Label is its own, showing its dynamic attribute “Mood”. */
const PERSON_WITH_DYNAMIC_ATTRIBUTES: SectionDoc = {
  ...PERSON,
  label: {
    en: `Somebody {${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: MOOD_ID })}}`,
  },
  dynamicAttributes: {
    [MOOD_ID]: {
      name: 'Mood',
      description: 'How the person seemed when they were last mentioned.',
      type: 'number',
      value: { number: 3 },
    },
    [UNUSED_ID]: {
      name: 'Unused',
      type: 'datetime',
      value: { date: '2001-02-03' },
    },
  },
};

// Storybook has no host to save to, so every save is refused, which is also
// what puts the refusal alert on screen to look at.
const refuseToSave = () =>
  Promise.resolve({
    status: 'refused' as const,
    message: codebookRefusalMessage({ kind: 'unreachable' }),
    refusal: { kind: 'unreachable' } as const,
  });

function ExistingNodeEditor({
  document = PERSON,
}: Readonly<{ document?: SectionDoc }>) {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <CodebookEntityEditor
        mode="update"
        sessionKey="storybook-person-open-1"
        subject={{ entity: 'node', type: PERSON_ID }}
        initialDraft={document}
        authoritativeDocument={document}
        existingEntityNames={['Place']}
        // Present so the pair of footer buttons is the pair a researcher meets.
        onCancel={() => undefined}
        onSubmit={refuseToSave}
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
          <Story />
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
      'Label',
      'Dynamic attributes',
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

/** The dialog of a node type, opened to its Label or a dynamic attribute. */
const renderOpenedTo = (focus: string) => () => (
  <CodebookEntityEditor
    mode="update"
    sessionKey={`storybook-opened-to-${focus}`}
    dialog={{ title: 'Edit this node type', open: true }}
    subject={{ entity: 'node', type: PERSON_ID }}
    focus={focus}
    initialDraft={PERSON_WITH_DYNAMIC_ATTRIBUTES}
    authoritativeDocument={PERSON_WITH_DYNAMIC_ATTRIBUTES}
    existingEntityNames={['Place']}
    onCancel={() => undefined}
    onSubmit={refuseToSave}
  />
);

/** An editor opened to a dynamic attribute has the focus on its Edit button. */
export const OpenedToADynamicAttribute: Story = {
  render: renderOpenedTo(UNUSED_ID),
  play: async () => {
    const dialog = within(await screen.findByRole('dialog'));
    const button = await dialog.findByRole('button', {
      name: 'Edit dynamic attribute Unused',
    });
    await waitFor(() => expect(button).toHaveFocus());
  },
};

/**
 * The Label: a section of its own before the dynamic attributes, with a text
 * editor. An editor opened to the label has the focus in that text editor.
 */
export const Label: Story = {
  render: renderOpenedTo('label'),
  play: async () => {
    const dialog = within(await screen.findByRole('dialog'));
    const field = await dialog.findByRole('textbox', { name: 'Label' });
    await waitFor(() => expect(field).toHaveFocus());
    await expect(field).toHaveTextContent('Somebody Mood');
    await expect(
      dialog.getByText(
        'Shown on each node of this type during the interview. The label can be different in each language.',
      ),
    ).toBeVisible();
  },
};

/**
 * The dynamic attributes section: each with what its value is, and its
 * description under it. One that the Label shows cannot be deleted.
 */
export const DynamicAttributes: Story = {
  render: () => (
    <ExistingNodeEditor document={PERSON_WITH_DYNAMIC_ATTRIBUTES} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole('list', { name: 'Dynamic attributes' });
    const names = () =>
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('data span')?.textContent);
    await expect(names()).toEqual(['Mood', 'Unused']);
    await expect(
      within(list).getByText(
        'How the person seemed when they were last mentioned.',
      ),
    ).toBeVisible();
    await expect(within(list).getByText('February 3, 2001')).toBeVisible();
    // With a description or without one, the value is beside the pill.
    for (const item of within(list).getAllByRole('listitem')) {
      const pill = item.querySelector('[data-variable-pill-size]');
      const value = item.querySelector('span[title]');
      await expectLevel(pill, value);
      await expect(
        (value?.getBoundingClientRect().left ?? 0) -
          (pill?.getBoundingClientRect().right ?? 0),
      ).toBeCloseTo(12, 0);
    }

    await userEvent.click(
      canvas.getByRole('button', { name: 'Delete dynamic attribute Mood' }),
    );
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      '“Mood” cannot be deleted, because it is used by the label of this node type. Remove it from there first.',
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Delete dynamic attribute Unused' }),
    );
    await waitFor(() => expect(names()).toEqual(['Mood']));
    await expect(canvas.queryByRole('alert')).toBeNull();
  },
};

const ONLY_DYNAMIC_ATTRIBUTES: SectionDoc = {
  dynamicAttributes: {
    [MOOD_ID]: { name: 'Mood', type: 'number', value: { number: 3 } },
  },
};

/** The editor of an owner with no appearance or label. */
const renderOwner = (entity: 'ego' | 'interview') => () => (
  <main className="mx-auto max-w-3xl p-6">
    <CodebookEntityEditor
      mode="update"
      sessionKey={`storybook-${entity}`}
      subject={{ entity }}
      initialDraft={ONLY_DYNAMIC_ATTRIBUTES}
      authoritativeDocument={{}}
      existingEntityNames={[]}
      onCancel={() => undefined}
      onSubmit={refuseToSave}
    />
  </main>
);

/** The participant has no appearance or label: only dynamic attributes. */
export const Participant: Story = {
  render: renderOwner('ego'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The description ends with a link to the documentation article, so the
    // paragraph's own text is matched from its start.
    await expect(
      canvas.getByText(
        /^The value of a dynamic attribute is calculated from other attributes, and is updated during the interview when they change\./,
      ),
    ).toBeVisible();
    await expect(
      canvas.getByRole('link', {
        name: 'documentation article about dynamic attributes',
      }),
    ).toHaveAttribute('target', '_blank');
    await expect(
      canvas.getByRole('list', { name: 'Dynamic attributes' }),
    ).toHaveTextContent('Mood');
    await expect(canvas.queryByRole('textbox', { name: 'Label' })).toBeNull();
  },
};

/** The interview has only dynamic attributes too. */
export const Interview: Story = {
  render: renderOwner('interview'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('list', { name: 'Dynamic attributes' }),
    ).toHaveTextContent('Mood');
    await expect(canvas.queryByRole('textbox', { name: 'Label' })).toBeNull();
  },
};

const KNOWS_ID = testTypeId('knows');

const NODE_TYPES: readonly ConnectionNodeType[] = [
  {
    id: PERSON_ID,
    name: 'Person',
    appearance: { color: 'node-color-seq-1', shape: { default: 'circle' } },
  },
  {
    id: PLACE_ID,
    name: 'Place',
    appearance: { color: 'node-color-seq-2', shape: { default: 'square' } },
  },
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
    await chooseSelectOption(userEvent, source, 'Place');
    await chooseSelectOption(userEvent, target, 'Person');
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
