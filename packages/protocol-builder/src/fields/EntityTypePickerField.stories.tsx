import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { buttonVariants } from '@codaco/fresco-ui/Button';
import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { REQUIRED } from '../form/requiredField.ts';
import { useEdgeTypeConnectionsReason } from '../sections/useEdgeTypeConnectionsReason.ts';
import { useStageNodeTypes } from '../sections/useStageSubject.ts';
import { chooseSelectOption } from '../testing/chooseSelectOption.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import { fixtureStageId, fixtureTypeId } from '../testing/protocolFixture.ts';
import { testTypeId } from '../testing/testId.ts';
import EntityTypePickerField, {
  EntitySubjectPickerField,
  NodeTypeListPickerField,
} from './EntityTypePickerField.tsx';

const ORGANISATION = testTypeId('organisation');
const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const REPORTS_TO = testTypeId('reports-to');

const meta = {
  title: 'Protocol Builder/Fields/Entity type picker',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Picks the node or edge type a stage works on. The chips are the protocol’s own codebook types, drawn the way a participant will see them, and they arrive through the package’s subscription rather than through a prop — so a type added, renamed or deleted elsewhere in the protocol changes what is offered without the section doing anything. A stored type the codebook no longer defines is kept and named, so the researcher can see the reference they have to replace.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('name-generator-1'),
    sectionTitle: 'What this stage is about',
    children: (
      <Field<typeof EntitySubjectPickerField>
        name="subject"
        component={EntitySubjectPickerField}
        entityType="node"
        label="Type of person or thing"
        hint="Every person this stage collects is recorded as this type."
        required={REQUIRED}
      />
    ),
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The height and text size a design-system button of one size is drawn at,
 * measured from a probe carrying that size's own classes. Taken from the
 * system rather than written out, so a change to the scale moves both sides.
 */
function drawnSize(
  host: HTMLElement,
  size: 'default' | 'sm',
): { height: number; fontSize: string } {
  const probe = document.createElement('button');
  probe.className = buttonVariants({
    color: 'primary',
    ...(size === 'sm' ? { size } : {}),
  });
  probe.textContent = 'Probe';
  host.append(probe);
  const drawn = {
    height: probe.getBoundingClientRect().height,
    fontSize: getComputedStyle(probe).fontSize,
  };
  probe.remove();
  return drawn;
}

/**
 * The stage as the protocol holds it: one type chosen out of the two it has.
 *
 * The buttons that make and change a type are ordinary buttons on the page,
 * so they are drawn at the size every other button on the screen is. They
 * shipped a size down, which read as a different class of control.
 */
export const Chosen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const triggers = [
      await canvas.findByRole('button', { name: 'Create new node type' }),
      canvas.getByRole('button', { name: 'Edit this node type' }),
    ];
    const standard = drawnSize(canvasElement, 'default');
    const small = drawnSize(canvasElement, 'sm');
    // Without this the comparison below would hold for a button of any size.
    await expect(standard.height).not.toBe(small.height);

    for (const trigger of triggers) {
      await expect(trigger.getBoundingClientRect().height).toBe(
        standard.height,
      );
      await expect(getComputedStyle(trigger).fontSize).toBe(standard.fontSize);
    }
  },
};

/** Held elsewhere: every chip is there to read, and none of them can be picked. */
export const ASpectator: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The stage arrives from the host over a promise, so the editor — and
    // every control in it — is drawn a turn after the story mounts. Every play
    // in this file awaits its FIRST query for that reason.
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('radio', { name: 'person' }),
    ).toBeDisabled();
  },
};

/**
 * Choosing the other type. This stage carries nothing a change would cost, so
 * nothing is asked before it: what a change costs is the section's to judge,
 * and it says so by passing a question or not passing one.
 */
export const ChoosingAnotherType: Story = {
  args: { stageId: fixtureStageId('anonymisation-1') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('radio', { name: 'family member' }),
    );

    await expect(
      canvas.getByRole('radio', { name: 'family member' }),
    ).toBeChecked();
  },
};

/**
 * A type this editor never asked for, offered because it is in the codebook.
 * Nothing here was told about it: the picker subscribes for the types itself.
 */
export const ATypeAddedElsewhere: Story = {
  args: {
    seedEdit: (host) => {
      host.store.applyAsCollaborator(
        sectionId({ kind: 'codebookNode', typeId: ORGANISATION }),
        nodeTypeFixture({
          name: 'organisation',
          color: 'node-color-seq-3',
          shape: { default: 'square' },
        }),
      );
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('radio', { name: 'organisation' }),
    ).toBeInTheDocument();
  },
};

/**
 * The type this stage names has been deleted. The choice is shown rather than
 * blanked — a group of chips with none of them selected reads as a question
 * nobody has answered, while the stage underneath is still pointed at the type
 * that is gone — and it cannot be chosen again once it has been replaced.
 */
export const ATypeThatWasDeleted: Story = {
  args: {
    seedEdit: (host) => {
      host.store.applyAsCollaborator(
        sectionId({ kind: 'codebookNode', typeId: PERSON }),
        undefined,
      );
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByText(
        'This type is no longer in the codebook. Choose another one.',
      ),
    ).toBeInTheDocument();
    // Said by the control itself. Nothing was interrupted: the researcher has
    // not asked for anything yet, so there is nothing to refuse in a dialog.
    await expect(screen.queryByRole('dialog')).toBeNull();
  },
};

/**
 * Making the type a stage needs, without leaving the stage.
 *
 * Inside the field itself, which is what Architect has always done
 * (`EntitySelectField`: its create button and the dialog it opens are part of
 * the control). The type is written to the codebook on its own, and the stage
 * is then pointed at it — two acts, because a stage just given a brand-new
 * type has no prompts, no form and no panels for it, and a host keeping the
 * stored protocol valid would be right to refuse the pair as one edit.
 */
export const MakingAType: Story = {
  args: { stageId: fixtureStageId('anonymisation-1') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Create new node type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Create new node type' }),
    );
    await userEvent.type(
      await editor.findByRole('textbox', { name: 'Node type name' }),
      'organisation',
    );
    await userEvent.click(editor.getByRole('button', { name: 'Save entity' }));

    // Chosen on the stage as it is created: finding it in a list that has just
    // grown is not what the researcher asked for.
    await expect(
      await canvas.findByRole('radio', { name: 'organisation' }),
    ).toBeChecked();
  },
};

/**
 * Changing the type the stage already holds — its name, its colour, the shape
 * a participant sees it drawn as — from the control that names it.
 */
export const EditingTheHeldType: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Edit this node type' }),
    );

    // Open on the type the stage holds, not on an empty draft.
    await expect(
      await within(
        await screen.findByRole('dialog', { name: 'Edit this node type' }),
      ).findByRole('textbox', { name: 'Node type name' }),
    ).toHaveValue('person');
  },
};

/** The same control for a kind of relationship rather than a kind of member. */
export const ChoosingAnEdgeType: Story = {
  args: {
    stageId: fixtureStageId('dyad-census-1'),
    sectionTitle: 'What this stage records',
    children: (
      <Field<typeof EntityTypePickerField>
        name="edgeType"
        component={EntityTypePickerField}
        entityType="edge"
        label="Type of connection"
        hint="Answering this stage records a connection of this kind."
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('button', { name: 'Create new edge type' }),
    ).toBeInTheDocument();
  },
};

/**
 * A caller that must not offer either. Architect's one such caller is the rule
 * builder, whose picker sits inside a dialog inside a dialog and where
 * inventing a type to write a rule about is a study nobody described.
 */
export const WithoutCodebookEditing: Story = {
  args: {
    children: (
      <Field<typeof EntityTypePickerField>
        name="entityTypeId"
        component={EntityTypePickerField}
        entityType="node"
        allowCodebookEditing={false}
        label="Type of person or thing"
        hint="The rule is about what this type already records."
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('radio', { name: 'person' }),
    ).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Create new node type' }),
    ).toBeNull();
    await expect(
      canvas.queryByRole('button', { name: 'Edit this node type' }),
    ).toBeNull();
  },
};

/**
 * A protocol with no node types at all — a fresh one, which is where a
 * researcher meets this control first.
 *
 * The empty state is not a dead end: the way out of "no types" is to make one,
 * and that is offered here rather than on a screen the researcher has to find.
 */
export const OnAProtocolWithNoTypes: Story = {
  args: {
    // A control holding nothing, because the shared fixture's stages all name
    // a type: the dangling reference a deleted one leaves is kept and shown,
    // which is a different state from having none to offer.
    children: (
      <Field<typeof EntityTypePickerField>
        name="entityTypeId"
        component={EntityTypePickerField}
        entityType="node"
        label="Type of person or thing"
        hint="Every person this stage collects is recorded as this type."
      />
    ),
    seedEdit: (host) => {
      for (const typeId of [PERSON, FAMILY_MEMBER]) {
        host.store.applyAsCollaborator(
          sectionId({ kind: 'codebookNode', typeId }),
          undefined,
        );
      }
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByText('No node types currently defined'),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Create new node type' }),
    ).toBeInTheDocument();
  },
};

/**
 * A stage that may show several node types, such as a Sociogram: a tick box
 * for each type. Adding a type asks nothing, because nothing the stage says
 * about its other types is lost.
 */
export const SeveralTypes: Story = {
  args: {
    stageId: fixtureStageId('sociogram-1'),
    children: (
      <Field<typeof EntitySubjectPickerField>
        name="subject"
        component={EntitySubjectPickerField}
        entityType="node"
        multiple
        label="Node types"
        hint="Select each type of node that this stage shows."
        required={REQUIRED}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const person = await canvas.findByRole('checkbox', { name: 'person' });
    const family = canvas.getByRole('checkbox', { name: 'family member' });
    await expect(person).toBeChecked();
    await expect(family).not.toBeChecked();

    await userEvent.click(family);
    await waitFor(async () => {
      await expect(family).toBeChecked();
    });
    await expect(person).toBeChecked();
    await expect(screen.queryByRole('dialog')).toBeNull();
  },
};

const NOT_FOCAL_REASON =
  'Nodes of this type are listed on this prompt, so they cannot be focal nodes.';
const NODE_UNAVAILABLE_TITLE = 'This node type is not available here';

/**
 * Several node types ticked for a setting that names some of a stage's node
 * types, such as the focal node types of a One-to-Many Dyad Census prompt.
 * No type can be made or edited here.
 *
 * A node type that cannot be ticked is drawn faded, with the reason in a popup
 * that opens on hover or focus. The popup gives the reason alone, because
 * editing the node type cannot remove it. A ticked type with a reason is faded
 * too, and can still be unticked.
 */
export const NodeTypesThatCannotBeChosen: Story = {
  args: {
    stageId: fixtureStageId('one-to-many-dyad-census-1'),
    children: (
      <Field<typeof NodeTypeListPickerField>
        name="focalTypes"
        component={NodeTypeListPickerField}
        unavailableReason={(typeId) =>
          typeId === PERSON || typeId === FAMILY_MEMBER
            ? NOT_FOCAL_REASON
            : undefined
        }
        initialValue={[PERSON]}
        label="Focal node types"
        hint="Nodes of these types take turns as the focal node, which is the node that the participant is asked about."
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const person = await canvas.findByRole('checkbox', { name: 'person' });
    const family = canvas.getByRole('checkbox', { name: 'family member' });
    await expect(person).toBeChecked();
    await expect(family).not.toBeChecked();
    await expect(
      canvas.queryByRole('button', { name: 'Create new node type' }),
    ).toBeNull();

    await expect(family).toHaveAttribute('aria-disabled', 'true');
    await expect(family).toBeEnabled();
    await expect(family).toHaveAccessibleDescription(NOT_FOCAL_REASON);

    await userEvent.hover(family);
    await awaitPassiveEffects();
    const popup = await screen.findByRole('dialog', {
      name: NODE_UNAVAILABLE_TITLE,
    });
    await waitFor(() => expect(popup).toBeVisible());
    await expect(popup).toHaveTextContent(NOT_FOCAL_REASON);
    await expect(within(popup).queryByRole('button')).toBeNull();
    await userEvent.unhover(family);

    await userEvent.click(family);
    await expect(family).not.toBeChecked();

    // A ticked type with a reason stays free to untick.
    await expect(person).not.toHaveAttribute('aria-disabled');
    await expect(person).toHaveAccessibleDescription(NOT_FOCAL_REASON);
    await userEvent.click(person);
    await waitFor(() => expect(person).not.toBeChecked());
  },
};

const CABIN_SHAPE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="6" y="34" width="88" height="58" rx="6" fill="#f2b84b"/><path d="M50 6 L50 34 M50 8 L72 16 L50 24" fill="#d9483b" stroke="#5b3a1e" stroke-width="4" stroke-linejoin="round"/><rect id="label-area" x="14" y="46" width="72" height="36" fill="#3b2a12"/></svg>';
const CABIN = testTypeId('cabin');

/** The opacity that a drawn element is shown at, with that of every ancestor. */
function shownOpacity(element: Element): number {
  let opacity = 1;
  for (
    let current: Element | null = element;
    current !== null;
    current = current.parentElement
  ) {
    opacity *= Number(getComputedStyle(current).opacity);
  }
  return opacity;
}

/**
 * A node type that draws itself with a custom shape and cannot be chosen is
 * faded the way a type with a built-in shape is: the shape's artwork, which
 * brings its own colours, and the label are shown at the same reduced
 * opacity as the rest of the chip.
 */
export const ACustomShapeThatCannotBeChosen: Story = {
  args: {
    stageId: fixtureStageId('one-to-many-dyad-census-1'),
    assetContent: {
      'cabin.svg': new Blob([CABIN_SHAPE], { type: 'image/svg+xml' }),
    },
    seedEdit: (host) => {
      host.store.applyAsCollaborator(sectionId({ kind: 'assets' }), {
        ...host.store.read(sectionId({ kind: 'assets' })).document,
        'cabin-image': {
          type: 'image',
          name: 'cabin.svg',
          source: 'cabin.svg',
        },
      });
      host.store.applyAsCollaborator(
        sectionId({ kind: 'codebookNode', typeId: CABIN }),
        {
          name: 'cabin',
          color: 'node-color-seq-3',
          customShapes: { cabin: { name: 'Cabin', asset: 'cabin-image' } },
          shape: { default: 'custom:cabin' },
        },
      );
    },
    children: (
      <Field<typeof NodeTypeListPickerField>
        name="focalTypes"
        component={NodeTypeListPickerField}
        unavailableReason={(typeId) =>
          typeId === PERSON || typeId === CABIN ? NOT_FOCAL_REASON : undefined
        }
        initialValue={[]}
        label="Focal node types"
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const cabin = await canvas.findByRole('checkbox', { name: 'cabin' });
    await expect(cabin).toHaveAttribute('aria-disabled', 'true');
    const cabinChip = cabin.closest('label');
    if (cabinChip === null) {
      throw new Error('A type is drawn inside its own label.');
    }
    const artwork = await waitFor(() => {
      const drawn = cabinChip.querySelector('[data-node-shape-artwork]');
      if (drawn === null) throw new Error('The custom shape is not drawn yet.');
      return drawn;
    });

    await expect(shownOpacity(artwork)).toBe(0.5);
    const label = within(cabinChip).getByText('cabin');
    await expect(shownOpacity(label)).toBe(0.5);
  },
};

/**
 * Each edge type's pill shows whether its edges have a direction, with a line
 * or an arrow between two endpoints, and whether its allowed connections limit
 * the node types that it connects, with a funnel after its name. The pill's
 * name is the type's own; screen readers read the same facts as its
 * description. `knows` is the type that the field holds.
 *
 * The fixture has no directed type without allowed connections, so one is
 * added here.
 */
export const EdgeTypePills: Story = {
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Connections',
    children: (
      <Field<typeof EntityTypePickerField>
        name="createEdge"
        component={EntityTypePickerField}
        entityType="edge"
        initialValue={KNOWS}
        label="Edge type to create"
      />
    ),
    seedEdit: (host) => {
      host.store.applyAsCollaborator(
        sectionId({ kind: 'codebookEdge', typeId: REPORTS_TO }),
        { name: 'reports_to', color: 'edge-color-seq-5', directed: true },
      );
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('radio', { name: 'reports_to' }),
    ).toHaveAccessibleDescription('Directed. Connects any two node types.');
    await expect(
      canvas.getByRole('radio', { name: 'asks_for_advice' }),
    ).toHaveAccessibleDescription(
      'Directed. Allowed connections: person to person, person to family member.',
    );
    await expect(
      canvas.getByRole('radio', { name: 'lives_with' }),
    ).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between family member and family member.',
    );
    const knows = canvas.getByRole('radio', { name: 'knows' });
    await expect(knows).toHaveAccessibleDescription(
      'Undirected. Connects any two node types.',
    );
    await expect(knows).toBeChecked();
  },
};

/** A Sociogram prompt's edge type picker, which knows the stage's node types. */
function StageEdgeTypePicker({
  allowCodebookEditing,
}: Readonly<{ allowCodebookEditing?: boolean }>) {
  const unavailableReason = useEdgeTypeConnectionsReason(useStageNodeTypes());
  return (
    <Field<typeof EntityTypePickerField>
      name="createEdge"
      component={EntityTypePickerField}
      entityType="edge"
      initialValue={KNOWS}
      unavailableReason={unavailableReason}
      label="Edge type to create"
      {...(allowCodebookEditing === undefined ? {} : { allowCodebookEditing })}
    />
  );
}

const LIVES_WITH_REASON =
  'Its allowed connections do not include an edge between two nodes of type person.';
const UNAVAILABLE_TITLE = 'This edge type is not available here';

/**
 * An edge type that cannot be chosen is drawn faded among the others, with the
 * reason in a popup. The stage shows people, and `lives_with` connects only
 * family members.
 *
 * It stays focusable, so the keyboard reaches it: the arrow keys move onto it
 * without choosing it, and its popup opens. Screen readers read it as
 * unavailable, with the reason in its description and how to reach the popup.
 *
 * Tab moves from the type into the popup, to the button that opens the type's
 * editor; Shift+Tab goes back to the type, and Escape closes the popup. Adding
 * an allowed connection between two people there makes the type one that can
 * be chosen.
 */
export const AnEdgeTypeThatCannotBeChosen: Story = {
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Connections',
    children: <StageEdgeTypePicker />,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const livesWith = await canvas.findByRole('radio', { name: 'lives_with' });
    await expect(livesWith).toHaveAttribute('aria-disabled', 'true');
    await expect(livesWith).toBeEnabled();
    await expect(livesWith).toHaveAccessibleDescription(
      `Undirected. Allowed connections: between family member and family member. ${LIVES_WITH_REASON} Press Tab to edit this edge type.`,
    );

    // The first arrow chooses the next type, as arrows in any radio group do;
    // the second lands on the one that cannot be chosen and chooses nothing.
    const knows = canvas.getByRole('radio', { name: 'knows' });
    await expect(knows).toBeChecked();
    knows.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await expect(livesWith).toHaveFocus();
    await expect(livesWith).not.toBeChecked();
    await expect(
      canvas.getByRole('radio', { name: 'asks_for_advice' }),
    ).toBeChecked();

    const popup = await screen.findByRole('dialog', {
      name: UNAVAILABLE_TITLE,
    });
    await waitFor(() => expect(popup).toBeVisible());
    await expect(popup).toHaveTextContent(LIVES_WITH_REASON);

    // Tab takes focus into the popup, and Shift+Tab brings it back.
    await userEvent.keyboard('{Tab}');
    const edit = within(popup).getByRole('button', {
      name: 'Edit edge type',
    });
    await expect(edit).toHaveFocus();
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    await expect(livesWith).toHaveFocus();
    await expect(popup).toBeVisible();

    // Escape closes it and leaves focus on the type.
    await userEvent.keyboard('{Tab}');
    await expect(edit).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: UNAVAILABLE_TITLE }),
      ).toBeNull(),
    );
    await expect(livesWith).toHaveFocus();

    // A click chooses nothing.
    await userEvent.click(livesWith);
    await expect(livesWith).not.toBeChecked();

    // Tab opens it again, and the button opens the edge type's editor.
    livesWith.focus();
    await userEvent.keyboard('{Tab}');
    const reopened = await screen.findByRole('dialog', {
      name: UNAVAILABLE_TITLE,
    });
    const editAgain = within(reopened).getByRole('button', {
      name: 'Edit edge type',
    });
    await waitFor(() => expect(editAgain).toHaveFocus());
    await userEvent.keyboard('{Enter}');

    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );
    await expect(
      editor.getByRole('textbox', { name: /Edge type name/u }),
    ).toHaveValue('lives_with');
    await userEvent.click(
      editor.getByRole('button', { name: 'Add connection' }),
    );
    const between = editor.getAllByRole('combobox', { name: 'Between' }).at(-1);
    const and = editor.getAllByRole('combobox', { name: 'and' }).at(-1);
    if (between === undefined || and === undefined) {
      throw new Error('The new connection has no node type controls.');
    }
    await chooseSelectOption(userEvent, between, 'person');
    await chooseSelectOption(userEvent, and, 'person');
    await userEvent.click(editor.getByRole('button', { name: 'Save entity' }));

    // The type can be chosen as soon as the change is saved.
    await waitFor(() => expect(livesWith).not.toHaveAttribute('aria-disabled'));
    await waitFor(() => expect(livesWith).toHaveFocus());
    await expect(livesWith).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between family member and family member, between person and person.',
    );
    await userEvent.click(livesWith);
    await expect(livesWith).toBeChecked();
  },
};

/**
 * Where the codebook cannot be edited, the popup gives the reason alone, and
 * Tab moves on past the type as it does from any other.
 */
export const AnEdgeTypeThatCannotBeChosenOrEdited: Story = {
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Connections',
    children: <StageEdgeTypePicker allowCodebookEditing={false} />,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const livesWith = await canvas.findByRole('radio', { name: 'lives_with' });
    await expect(livesWith).toHaveAccessibleDescription(
      `Undirected. Allowed connections: between family member and family member. ${LIVES_WITH_REASON}`,
    );
    livesWith.focus();
    const popup = await screen.findByRole('dialog', {
      name: UNAVAILABLE_TITLE,
    });
    await expect(popup).toHaveTextContent(LIVES_WITH_REASON);
    await expect(within(popup).queryByRole('button')).toBeNull();
  },
};
