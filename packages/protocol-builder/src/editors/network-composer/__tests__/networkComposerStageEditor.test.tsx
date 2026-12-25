import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';

import { getInterfaceTemplate } from '../../../interfaces/templates.ts';
import {
  attributeField,
  chooseAttributeById,
} from '../../../testing/attributePicker.ts';
import {
  fixtureLayoutId,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import {
  expectOpenedAsANewStage,
  NEW_STAGE_POSITION,
} from '../../__tests__/creationSignal.ts';
import { composerEditor } from './composerFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);

const openFixture = () =>
  renderStageEditor({ stageId: 'network-composer-1', editor: composerEditor });

/** A stage of this interface as the package's own template creates one. */
const openNewStage = () =>
  renderStageEditor({
    stage: {
      id: testId('network-composer-new'),
      type: 'NetworkComposer',
      fields: getInterfaceTemplate('NetworkComposer'),
    },
    editor: composerEditor,
  });

describe('the network composer stage editor', () => {
  /**
   * A stage the host is CREATING, opened the way a host opens one: from this
   * interface's own template, not yet in the interview, and carrying the
   * position it is about to be inserted at.
   */
  it('opens a stage being created on the creation the host carries', async () => {
    renderStageEditor({
      create: { type: 'NetworkComposer', position: NEW_STAGE_POSITION },
      editor: composerEditor,
    });

    await expectOpenedAsANewStage('Network Composer');
  });

  /**
   * A new stage arrives holding what the interface's template gives it, and
   * nothing else — here, the automatic layout the composer was designed
   * around. Split from the save below so neither claim can hide the other: a
   * template that arrived empty would still let a filled-in stage save.
   */
  it('opens a new stage on the layout mode its template ships', async () => {
    openNewStage();

    expect(
      await screen.findByRole('textbox', { name: 'Stage name' }),
    ).toHaveValue('');
    expect(
      screen.getByRole('switch', {
        name: 'Start with automatic layout switched on',
      }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  /**
   * Automatic layout is a switch inside the canvas layout section, as released
   * Architect had it inside its node configuration — not the shared two-card layout-mode picker.
   *
   * The shared cards are written for a stage that is GIVEN its nodes: manual
   * mode leaves every one of them in a bucket at the foot of the canvas, and
   * automatic mode is how the stage arranges them. A composer's nodes arrive
   * one at a time as the participant adds them, and the participant has a
   * layout switch of their own — so the setting decides only how the stage
   * opens, which is what the switch's own words say.
   */
  it('offers automatic layout as a switch inside the canvas layout', async () => {
    openFixture();

    const group = within(
      await screen.findByRole('region', { name: 'Automatic layout' }),
    );
    expect(
      group.getByRole('switch', {
        name: 'Start with automatic layout switched on',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('listbox', { name: 'Layout mode' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/bucket/)).not.toBeInTheDocument();
  });

  /** The switch reaches the same key the shared picker wrote. */
  it('writes the automatic-layout switch to the stage', async () => {
    const harness = openFixture();

    await harness.user.click(
      await screen.findByRole('switch', {
        name: 'Start with automatic layout switched on',
      }),
    );

    const saved = await harness.submit();
    expect(saved?.stageDocument.behaviours).toMatchObject({
      automaticLayout: true,
    });
  });

  /**
   * A composer's own minimum: a name, a node type the participant adds,
   * somewhere to put what they type when they add one, somewhere to remember
   * where they put it, and something behind the canvas.
   */
  it('saves a new stage once it has been given the minimum it needs', async () => {
    const harness = openNewStage();

    const name = await screen.findByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(name);
    await harness.user.type(name, 'Build');
    await harness.user.click(
      screen.getByRole('button', { name: 'Add a node type' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await harness.user.click(dialog.getByRole('radio', { name: 'person' }));
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await chooseAttributeById(
      harness.user,
      attributeField('Create or select an attribute for the quick-add form'),
      personVariable('composerName'),
    );
    await chooseAttributeById(
      harness.user,
      attributeField('Layout'),
      fixtureLayoutId('layout'),
    );
    expect(
      screen.getByRole('spinbutton', { name: 'Number of concentric circles' }),
    ).toHaveDisplayValue('4');

    const saved = await harness.submit();
    expect(saved?.stageDocument).toMatchObject({
      label: 'Build',
      nodes: [
        {
          id: expect.any(String) as unknown as string,
          subject: { entity: 'node', type: PERSON },
          // Labelled with the type's name until the researcher words it.
          label: { 'en-US': 'person' },
          quickAdd: personVariable('composerName'),
        },
      ],
      layout: fixtureLayoutId('layout'),
      background: { concentricCircles: 4 },
      behaviours: { automaticLayout: true },
    });
  });

  /**
   * The refusal has to be attributable: a researcher looking at the outline
   * has to be told which section is holding the save up, not only that
   * something is.
   */
  it('refuses a stage with nowhere to remember node positions, and says where', async () => {
    // Opened without one rather than emptied on screen: the attribute picker
    // chooses, and a researcher cannot un-choose in it — there is no blank row
    // in the window — so a stage with nowhere to remember positions is one
    // that arrived that way, which a half-written draft or an import does.
    const composer = loadFixtureStage('network-composer-1');
    const { layout: _layout, ...withoutPositions } = composer.fields;
    const harness = renderStageEditor({
      stage: {
        id: composer.id,
        type: 'NetworkComposer',
        fields: withoutPositions,
      },
      editor: composerEditor,
    });
    await harness.opened();

    expect(await harness.submit()).toBeNull();
    expect(
      harness
        .outline()
        .filter((section) => section.state === 'Has a problem')
        .map((section) => section.title),
    ).toEqual(['Canvas layout']);
  });
  /**
   * A type the researcher named is shown in the direction of its own name. A
   * type the codebook no longer has is shown as interface wording that starts
   * with the stored id, and that wording follows the interface's direction:
   * taking the direction from the id would lay a right-to-left translation out
   * left to right.
   */
  it('gives only a type name its own direction, not the message for a missing type', async () => {
    const composer = loadFixtureStage('network-composer-1');
    const missingNode = testTypeId('missing-node-type');
    const missingEdge = testTypeId('missing-edge-type');
    const harness = renderStageEditor({
      stage: {
        id: composer.id,
        type: 'NetworkComposer',
        fields: {
          ...composer.fields,
          nodes: [
            {
              id: testId('named-entry'),
              subject: { entity: 'node', type: PERSON },
              label: { 'en-US': 'Named' },
            },
            {
              id: testId('dangling-entry'),
              subject: { entity: 'node', type: missingNode },
              label: { 'en-US': 'Dangling' },
            },
          ],
          edges: [{ subject: { entity: 'edge', type: missingEdge } }],
        },
      },
      editor: composerEditor,
    });
    await harness.opened();

    expect(await screen.findByText('person')).toHaveAttribute('dir', 'auto');
    expect(
      await screen.findByText(
        `${missingNode} — this node type is no longer in the codebook`,
      ),
    ).not.toHaveAttribute('dir');
    expect(
      await screen.findByText(
        `${missingEdge} — this edge type is no longer in the codebook`,
      ),
    ).not.toHaveAttribute('dir');
  });
});
