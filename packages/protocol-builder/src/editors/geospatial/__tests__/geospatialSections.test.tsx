import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { LocalizedString } from '@codaco/protocol-validation';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../../../localization/localizedText.ts';
import {
  attributeField,
  chooseAttributeById,
  inventAttribute,
  offeredAttributes,
  unavailableAttributes,
  unavailableReason,
} from '../../../testing/attributePicker.ts';
import {
  expectMapboxMocked,
  mapsBuilt,
  resetMapboxMock,
} from '../../../testing/mapboxMock.ts';
import {
  loadFixtureStage,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import {
  awaitLayerRead,
  enterCoordinate,
  geospatialSections,
  mapOptionsOf,
  openPrompt,
} from './geospatialFixtures.tsx';

/**
 * The prompt text is a rich-text editor, and its editing surface cannot be
 * driven in jsdom: ProseMirror places the caret through `elementFromPoint` and
 * `getClientRects`, neither of which jsdom implements, so typing throws rather
 * than producing text. A plain input carrying the same value keeps these tests
 * about what they are for — what a geospatial prompt records, and what reaches
 * the stage — and the editor itself is covered by its own test.
 */
vi.mock('../../../fields/RichTextField.tsx', () => ({
  default: ({
    id,
    name,
    value,
    onChange,
  }: Readonly<{
    id?: string;
    name?: string;
    value?: unknown;
    onChange?: (next: string) => void;
  }>) => (
    <input
      id={id}
      name={name}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

const openEditor = () =>
  renderStageEditor({
    stageId: fixtureStageId('geospatial-1'),
    sections: geospatialSections,
  });

/** The stage this stage's own subject also appears on, as a form. */
const ALTER_FORM = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('alter-form-1'),
});

/** The node type both of them are about. */
const PERSON_TYPE = fixtureTypeId('node', 'person');
const PERSON = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });

/** The fixture's location attribute, which the stage's own prompt records. */
const LOCATION = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'location',
);
/** Attributes a collaborator adds to the person type. */
const WORKPLACE = testVariableId('workplace');
const NICKNAME = testVariableId('nickname');

/**
 * Rewrites one section of the protocol as somebody else's change.
 *
 * The whole document, because that is what a section write is; the caller
 * reads what is there and hands back what it should be instead.
 */
const asCollaborator = (
  harness: ReturnType<typeof openEditor>,
  section: ReturnType<typeof sectionId>,
  rewrite: (current: Record<string, unknown>) => Record<string, unknown>,
): void => {
  const current = harness.host.store.read(section).document;
  act(() => {
    harness.host.store.applyAsCollaborator(section, rewrite({ ...current }));
  });
};

type AddedField = Readonly<{
  id: string;
  variable: string;
  prompt: Readonly<Record<string, string>>;
}>;

/**
 * A form stage with `added` placed at the end of its document, in the form's
 * default language, and in its register of fields.
 */
const withFormFields =
  (...added: readonly AddedField[]) =>
  (stage: Record<string, unknown>): Record<string, unknown> => {
    const form =
      typeof stage.form === 'object' && stage.form !== null
        ? (stage.form as Record<string, unknown>)
        : {};
    const fields = Array.isArray(form.fields) ? form.fields : [];
    const content =
      typeof form.content === 'object' && form.content !== null
        ? (form.content as Record<string, string>)
        : {};
    const blocks = added.map(({ id }) => fieldBlockMarkdown(id)).join('\n\n');
    const english = content['en-US'];
    return {
      ...stage,
      form: {
        ...form,
        content: {
          ...content,
          'en-US': english === undefined ? blocks : `${english}\n\n${blocks}`,
        },
        fields: [...fields, ...added],
      },
    };
  };

/**
 * One more attribute this stage's prompts could record a place in, called
 * `name` and filed under `testVariableId(name)`.
 */
const addLocationAttribute = (
  harness: ReturnType<typeof openEditor>,
  name: string,
): void => {
  asCollaborator(harness, PERSON, (person) => ({
    ...person,
    variables: {
      ...(typeof person.variables === 'object' && person.variables !== null
        ? person.variables
        : {}),
      [testVariableId(name)]: { name, type: 'location' },
    },
  }));
};

/**
 * The stage as another tool could have authored it: two prompts recording one
 * attribute.
 *
 * Not reachable through this editor, which is the point — the picker offers no
 * attribute a sibling prompt records — so the state a save gate exists for is
 * seeded rather than performed.
 */
const openTwoPromptsOnOneAttribute = () => {
  const { id, type, fields } = loadFixtureStage('geospatial-1');
  return renderStageEditor({
    stage: {
      id,
      type,
      fields: {
        ...fields,
        prompts: [
          {
            id: testId('geospatial-prompt-1'),
            text: { 'en-US': 'Where do you live?' },
            variable: LOCATION,
          },
          {
            id: testId('geospatial-prompt-2'),
            text: { 'en-US': 'Where do you work?' },
            variable: LOCATION,
          },
        ],
      },
    },
    sections: geospatialSections,
  });
};

describe('the map a geospatial stage shows', () => {
  it('runs against a mocked Mapbox SDK, and builds no map by mounting', async () => {
    resetMapboxMock();
    await expectMapboxMocked();
    openEditor();

    await screen.findByRole('button', { name: 'Change the API key' });
    expect(mapsBuilt()).toEqual([]);
  });

  /**
   * Four decisions a researcher makes at different times, each finishable on
   * its own, so the outline reports on each of them separately.
   */
  it('reports each map decision separately', async () => {
    const harness = openEditor();

    await waitFor(() => expect(harness.outline()).toHaveLength(6));
    expect(harness.outline().map((entry) => entry.title)).toEqual([
      'Map access',
      'Map layers',
      'Prompts',
      'Map appearance',
      'Map starting position',
      'Customize built-in wording',
    ]);
  });

  /**
   * A key and a layer are stored resources. The field holds an asset id and
   * nothing else — there is no file field and no URL field for either, which
   * is what keeps a key out of the protocol document and off this screen.
   */
  it('takes the key and the layer from the resource picker, and nothing else', async () => {
    openEditor();

    expect(
      await screen.findByRole('button', { name: 'Change the API key' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change the map layer' }),
    ).toBeInTheDocument();
    // Exactly two resources are chosen here, and both through a picker.
    expect(
      screen
        .getAllByRole('button')
        .map((button) => button.textContent ?? '')
        .filter((label) => /^(Change|Select) the/.test(label)),
    ).toHaveLength(2);
    expect(screen.queryByRole('textbox', { name: /API key/i })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /map layer/i })).toBeNull();
    // The manifest holds a value for the fixture's key. It is the host's, and
    // it must not be anywhere on this screen.
    expect(document.body.innerHTML).not.toContain('pk.eyJ1');
  });

  /**
   * A researcher without a Mapbox account cannot finish this stage, and the
   * only way out of that is the documentation. Architect linked it from this
   * hint, so the words have to arrive as a link a researcher can follow, not
   * as the tags the message writes them in.
   */
  it('sends a researcher without a key to the interface documentation', async () => {
    openEditor();

    const documentation = await screen.findByRole('link', {
      name: 'documentation',
    });

    expect(documentation).toHaveAttribute(
      'href',
      'https://documentation.networkcanvas.com/en/design-protocols/interface-documentation/geospatial/',
    );
  });

  /**
   * The one thing this field exists to do: the property a participant's answer
   * is stored as is read from the layer itself, not typed. The harness serves
   * the real bytes of `regions.geojson`, whose features carry `name`, so a
   * field that offered a guess — or reported the layer as unreadable — fails
   * here.
   */
  it('offers the properties the chosen map layer actually carries', async () => {
    openEditor();

    const picker = await awaitLayerRead();

    expect(
      [...picker.querySelectorAll('option')].map((option) => option.value),
    ).toContain('name');
  });

  it('stops saying that the map layer is being read once it has been read', async () => {
    const read = globalThis.fetch;
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetching = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (...request) => {
        await held;
        return read(...request);
      });
    try {
      openEditor();
      // The check made as the stage opens cannot look at the property yet.
      expect(await screen.findByText(/still being read/)).toBeVisible();

      release();
      await waitFor(() =>
        expect(screen.queryByText(/still being read/)).not.toBeInTheDocument(),
      );
      expect(
        screen.getByRole('combobox', { name: 'Map selection property' }),
      ).not.toHaveAttribute('aria-invalid', 'true');
    } finally {
      fetching.mockRestore();
    }
  });

  it('saves a different basemap, transit, and starting zoom', async () => {
    const harness = openEditor();

    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Mapbox style' }),
      'mapbox://styles/mapbox/dark-v11',
    );
    await harness.user.click(
      screen.getByRole('switch', { name: 'Show public transit' }),
    );
    const zoom = screen.getByRole('spinbutton', { name: 'Starting zoom' });
    await harness.user.clear(zoom);
    await harness.user.type(zoom, '14');

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(mapOptionsOf(request?.stageDocument ?? {})).toMatchObject({
      style: 'mapbox://styles/mapbox/dark-v11',
      showTransit: true,
      initialZoom: 14,
      // Untouched keys of the same object survive: each control writes at its
      // own path inside `mapOptions`, so a setting nothing here touched is not
      // swept away by one that changed.
      tokenAssetId: 'mapbox_token',
      dataSourceAssetId: 'geo_data',
      targetFeatureProperty: 'name',
    });
  });

  it('saves the highlight colour selectable areas are drawn in', async () => {
    const harness = openEditor();

    await harness.user.click(screen.getByRole('radio', { name: 'Sea Green' }));

    const request = await harness.submit();
    expect(mapOptionsOf(request?.stageDocument ?? {}).color).toBe(
      'ord-color-seq-1',
    );
  });

  /**
   * Searching is the only way a participant reaches somewhere that is not
   * already on screen, so whether it is offered is a decision about what the
   * stage asks of them rather than a detail of the map. `allowSearch` is an
   * optional key, and an optional key with no control of its own is one a
   * researcher can neither read nor change — so it is asserted directly here
   * rather than only as part of a stage that round-trips.
   */
  it('saves whether the participant may search the map', async () => {
    const harness = openEditor();

    await harness.user.click(
      screen.getByRole('switch', { name: 'Allow location search' }),
    );

    const request = await harness.submit();
    expect(mapOptionsOf(request?.stageDocument ?? {}).allowSearch).toBe(true);
  });

  it('opens with searching switched on when the stage already allows it', () => {
    const { id, type, fields } = loadFixtureStage('geospatial-1');
    const seededOptions =
      typeof fields.mapOptions === 'object' && fields.mapOptions !== null
        ? fields.mapOptions
        : {};
    renderStageEditor({
      stage: {
        id,
        type,
        fields: {
          ...fields,
          mapOptions: { ...seededOptions, allowSearch: true },
        },
      },
      sections: geospatialSections,
    });

    expect(
      screen.getByRole('switch', { name: 'Allow location search' }),
    ).toBeChecked();
  });

  it('saves a starting centre entered as two coordinates', async () => {
    const harness = openEditor();

    await enterCoordinate(harness, 'Longitude', '-0.12');
    await enterCoordinate(harness, 'Latitude', '51.5');

    const request = await harness.submit();
    expect(mapOptionsOf(request?.stageDocument ?? {}).center).toEqual([
      -0.12, 51.5,
    ]);
  });

  it('refuses a centre outside the world', async () => {
    const harness = openEditor();

    await enterCoordinate(harness, 'Longitude', '999');

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Longitude must be between -180 and 180.'),
    ).toBeInTheDocument();
  });

  /**
   * One decision with one name, as released Architect asked it
   * (`sections/MapOptions.tsx:361-393`): a starting view is where the map is
   * centred AND how far in, and the rebuild asked it as two separately named
   * fields. Architect offered the map alone; the three typed numbers stay,
   * because they are the only way to set an exact view and they keep working
   * where no map can be drawn.
   */
  it('asks the starting view as Architect’s single named group', async () => {
    const harness = openEditor();
    await harness.opened();

    const view = screen.getByRole('group', { name: 'Initial map view' });
    // Anchored on both sides, so a sentence with anything else in it fails.
    // "Required" is the field's own marker and the gap after it the empty
    // error slot, which every required control in the package carries.
    expect(view).toHaveAccessibleDescription(
      /^Required Configure the initial map view to adjust where it will be centered and zoomed to\.\s*$/,
    );
    expect(
      within(view).getByRole('spinbutton', { name: 'Longitude' }),
    ).toBeInTheDocument();
    expect(
      within(view).getByRole('spinbutton', { name: 'Latitude' }),
    ).toBeInTheDocument();
    expect(
      within(view).getByRole('spinbutton', { name: 'Starting zoom' }),
    ).toBeInTheDocument();
    expect(
      within(view).getByRole('button', {
        name: 'Set the starting view on a map',
      }),
    ).toBeInTheDocument();

    // And no second field beside it: the rebuild's pair is gone.
    expect(screen.queryByRole('group', { name: 'Starting center' })).toBeNull();
    // The whole list of named groups in the section, so a second field beside
    // this one fails here rather than passing on a lookup by name. The
    // section's own fieldset is unnamed and is not one of them.
    const named = within(
      screen.getByRole('region', { name: 'Map starting position' }),
    ).getAllByRole('group', { name: /.+/ });
    expect(named).toEqual([view]);
  });

  /**
   * The zoom keeps a registered field of its own inside that group: the
   * protocol stores it beside the centre rather than within it, and only a
   * registered path is read back, written and refused where the researcher set
   * it.
   */
  it('refuses a zoom the map cannot show, in the control’s own words', async () => {
    const harness = openEditor();

    const zoom = within(
      screen.getByRole('group', { name: 'Initial map view' }),
    ).getByRole('spinbutton', { name: 'Starting zoom' });
    await harness.user.clear(zoom);
    await harness.user.type(zoom, '30');

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Starting zoom must be between 0 and 22.'),
    ).toBeInTheDocument();
  });
});

describe('the places a geospatial stage asks about', () => {
  it('shows each prompt as the participant will read it', async () => {
    openEditor();

    expect(await screen.findByText('Where do you live?')).toBeInTheDocument();
  });

  /**
   * The dialog's fields sit in the titled group Architect gave them
   * (`sections/GeospatialPrompts/PromptFields.tsx:111-128`): the question the
   * participant is asked stands on its own, and what the answer is STORED in
   * is a decision of its own, with a sentence saying so.
   */
  it('groups the answer’s attribute under Architect’s heading', async () => {
    const harness = openEditor();
    await harness.opened();
    addLocationAttribute(harness, 'workplace');

    const dialog = await openPrompt(harness, 'Create new prompt');
    const group = dialog.getByRole('region', { name: 'Location response' });
    expect(group).toHaveAccessibleDescription(
      "Choose the location attribute that stores the participant's selection.",
    );
    expect(group).toContainElement(attributeField('Location attribute', group));
    // The question itself is outside it, as Architect had it.
    expect(
      within(group).queryByRole('textbox', { name: 'Prompt text' }),
    ).toBeNull();
  });

  it('adds a prompt recording an existing location attribute', async () => {
    const harness = openEditor();
    await harness.opened();
    addLocationAttribute(harness, 'workplace');

    const dialog = await openPrompt(harness, 'Create new prompt');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Prompt text' }),
      'Work?',
    );
    // The attribute the stage's own prompt already records is not among them:
    // this list is what is left.
    const picker = attributeField('Location attribute');
    expect(await offeredAttributes(harness.user, picker)).toEqual([WORKPLACE]);
    await chooseAttributeById(harness.user, picker, WORKPLACE);
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const prompts = request?.stageDocument.prompts;
    expect(Array.isArray(prompts) ? prompts : []).toHaveLength(2);
    expect((Array.isArray(prompts) ? prompts : [])[1]).toMatchObject({
      text: { 'en-US': 'Work?' },
      variable: WORKPLACE,
    });
  });

  /**
   * The interview writes each answer into its own prompt's attribute, so two
   * prompts recording one attribute leave the stage holding only the last
   * place the participant chose — and nothing downstream can say so, because
   * both prompts name a location attribute and the schema is satisfied.
   *
   * The fixture's type has exactly one such attribute and its only prompt
   * already records it, so there is nothing left for a second prompt to
   * choose. Asked and answered where a network composer's form fields ask it
   * of their own siblings.
   */
  it('offers no location attribute another prompt already records', async () => {
    const harness = openEditor();
    await harness.opened();

    const dialog = await openPrompt(harness, 'Create new prompt');
    // Nothing to choose — and the field says so where the chosen attribute
    // would be. The trigger stays, because inventing one is still offered from
    // inside the window, which is the answer to having nothing free.
    const picker = attributeField('Location attribute');
    expect(await offeredAttributes(harness.user, picker)).toEqual([]);
    expect(
      dialog.getByText(
        'None of the existing attributes can be used here. Open the list to see why.',
      ),
    ).toBeInTheDocument();
    // The attribute is listed, with the prompt that records it.
    expect(await unavailableReason(harness.user, picker, LOCATION)).toBe(
      'Prompt 1 on this stage already records its answer in this attribute.',
    );
  });

  /**
   * The other half of the same rule, for the state the picker cannot prevent:
   * a stage that ARRIVED with two prompts on one attribute — authored by
   * another tool, or by an older version of this one — is refused at the row
   * that holds the duplicate, under the control that resolves it.
   */
  it('refuses to save a prompt holding an attribute another prompt records', async () => {
    const harness = openTwoPromptsOnOneAttribute();
    await harness.opened();

    await harness.user.click(
      screen.getAllByRole('button', { name: 'Edit prompt' })[1] as HTMLElement,
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      within(attributeField('Location attribute')).getByText('location'),
    ).toBeVisible();

    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(
      await dialog.findByText(
        'Another prompt on this stage already records this attribute, and the later answer would replace the earlier one. Choose a different attribute, or edit the existing prompt instead.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * Only an attribute that can hold a PLACE, whatever else the type carries.
   *
   * A geospatial answer is a point on a map. Offered a text attribute, a
   * researcher could bind a prompt to one and the interview would have
   * nowhere to put what the participant tapped — and the refusal, when it
   * came, would be the schema's rather than this control's.
   */
  it('offers no attribute that cannot hold a place', async () => {
    const harness = openEditor();
    await harness.opened();

    // Both added by somebody else, so nothing in the protocol uses either:
    // what keeps the nickname out of the list is its TYPE and nothing else,
    // and the free location attribute is what leaves the list non-empty now
    // that the stage's own prompt has taken the fixture's only one.
    asCollaborator(harness, PERSON, (person) => ({
      ...person,
      variables: {
        ...(typeof person.variables === 'object' && person.variables !== null
          ? person.variables
          : {}),
        [NICKNAME]: {
          name: 'nickname',
          type: 'text',
          component: 'Text',
        },
        [WORKPLACE]: {
          name: 'workplace',
          type: 'location',
        },
      },
    }));

    await openPrompt(harness, 'Create new prompt');
    const picker = attributeField('Location attribute');
    expect(await offeredAttributes(harness.user, picker)).toEqual([WORKPLACE]);
    // Listed, for its type, after the ones ruled out for a reason about this
    // stage.
    expect(await unavailableAttributes(harness.user, picker)).toEqual(
      expect.arrayContaining([NICKNAME]),
    );
    expect(await unavailableReason(harness.user, picker, NICKNAME)).toBe(
      'Only Location attributes can be used here.',
    );
  });

  /**
   * What the interview does with a geospatial answer: it writes the point the
   * participant tapped straight into the attribute, around whatever validation
   * the codebook holds for it.
   *
   * So an attribute a FORM collects — through those very rules — is not
   * offered here, or an export would carry checked and unchecked answers under
   * one name. The form is on another stage and a collaborator adds the field
   * while this editor is open, which is the only way the claim can be reached:
   * this stage's own use of the attribute is its own and is never counted
   * against it.
   */
  it('stops offering a location attribute a form elsewhere collects', async () => {
    const harness = openEditor();
    await harness.opened();
    // Asserted against an attribute no prompt on this stage records, so what
    // removes it from the list is the form elsewhere and nothing else.
    addLocationAttribute(harness, 'workplace');

    const before = await openPrompt(harness, 'Create new prompt');
    expect(
      await offeredAttributes(
        harness.user,
        attributeField('Location attribute'),
      ),
    ).toEqual([WORKPLACE]);
    await harness.user.click(before.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    asCollaborator(
      harness,
      ALTER_FORM,
      withFormFields({
        id: testId('field-added-1'),
        variable: WORKPLACE,
        prompt: { 'en-US': 'Where do they work?' },
      }),
    );

    const after = await openPrompt(harness, 'Create new prompt');
    const picker = attributeField('Location attribute');
    expect(await offeredAttributes(harness.user, picker)).toEqual([]);
    expect(
      after.getByText(
        'None of the existing attributes can be used here. Open the list to see why.',
      ),
    ).toBeInTheDocument();
    expect(await unavailableReason(harness.user, picker, WORKPLACE)).toBe(
      'The "Alter Form" stage collects this attribute and validates each answer, so it cannot also be set here without validation.',
    );
  });

  /**
   * The save-time half of that same rule, for the state the picker cannot
   * prevent.
   *
   * Filtering the list only decides what is offered at the moment it renders.
   * A form elsewhere that starts collecting the attribute WHILE the row dialog
   * stands open — a collaborator's field, an import replayed underneath — is
   * never offered here at all, and without a gate the row closes on a conflict
   * only protocol validation would report, long after the edit. Architect
   * refuses it at the control that resolves it.
   */
  it('refuses a prompt whose attribute a form elsewhere starts collecting', async () => {
    const harness = openEditor();
    await harness.opened();
    addLocationAttribute(harness, 'workplace');

    const dialog = await openPrompt(harness, 'Create new prompt');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Prompt text' }),
      'Work?',
    );
    const picker = attributeField('Location attribute');
    expect(await offeredAttributes(harness.user, picker)).toEqual([WORKPLACE]);
    await chooseAttributeById(harness.user, picker, WORKPLACE);

    // Somebody else's form field, arriving after the pick was made. The
    // picker takes the attribute off its own list as the revision arrives,
    // which is what has to be waited for: the pick stays in the field, and
    // that is precisely the row the gate exists to refuse.
    asCollaborator(
      harness,
      ALTER_FORM,
      withFormFields({
        id: testId('field-added-1'),
        variable: WORKPLACE,
        prompt: { 'en-US': 'Where do they work?' },
      }),
    );
    // The picker saying so is how this test knows the revision has arrived;
    // the pick itself stays in the field, which is the row the gate refuses.
    expect(
      await dialog.findByText(
        'The "Alter Form" stage collects this attribute and validates each answer, so it cannot also be set here without validation.',
      ),
    ).toBeInTheDocument();

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      await dialog.findByText(
        '"workplace" is collected by a form elsewhere in this protocol, so it cannot be written by this stage (values written here would bypass its validation)',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * A conflict the protocol ARRIVED with is not one this edit introduced, and
   * the prompt holding it is not where a researcher can resolve it — the form
   * collecting the attribute is on another stage they may not be able to
   * reach. So a prompt re-saved on the attribute it was already saved with
   * still saves, exactly as Architect's unchanged-pick escape does.
   */
  it('still saves a prompt re-saved on the attribute it arrived with', async () => {
    const harness = openEditor();
    await harness.opened();
    addLocationAttribute(harness, 'workplace');

    const dialog = await openPrompt(harness, 'Edit prompt');
    const picker = attributeField('Location attribute');
    expect(await offeredAttributes(harness.user, picker)).toEqual([
      LOCATION,
      WORKPLACE,
    ]);

    // The form starts collecting BOTH: the free attribute leaving the picker
    // is how this test knows the revision arrived, and the prompt's own
    // attribute — kept in the list because the field holds it — is the one
    // the gate must let past.
    asCollaborator(
      harness,
      ALTER_FORM,
      withFormFields(
        {
          id: testId('field-added-1'),
          variable: WORKPLACE,
          prompt: { 'en-US': 'Where do they work?' },
        },
        {
          id: testId('field-added-2'),
          variable: LOCATION,
          prompt: { 'en-US': 'Where do they live?' },
        },
      ),
    );
    expect(await offeredAttributes(harness.user, picker)).toEqual([LOCATION]);

    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  /**
   * A location attribute created here is a real part of the protocol, made
   * through the codebook — not something this prompt invented for itself and
   * wrote into the stage: it is held with the stage and written to the
   * codebook when the stage is saved. It is also BOUND to the prompt that
   * asked for it, or the researcher has to go and find it themselves.
   */
  it('creates a location attribute through the codebook, and binds it', async () => {
    const harness = openEditor();

    const dialog = await openPrompt(harness, 'Create new prompt');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Prompt text' }),
      'Where were you born?',
    );
    await inventAttribute(
      harness.user,
      attributeField('Location attribute'),
      'born',
    );

    // The picker shows the researcher's NAME for the attribute, and the prompt
    // stores its id, so both are read: the field for what is on screen, and the
    // saved stage for the reference that outlives the dialog.
    await waitFor(() =>
      expect(
        within(attributeField('Location attribute')).getByText('born'),
      ).toBeVisible(),
    );

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    // Adding the prompt made the attribute the stage's: the editor holds it,
    // as a location, and the protocol does not until the stage is saved.
    const isBorn = (variable: { name: string; type: string }) =>
      variable.name === 'born' && variable.type === 'location';
    const created = Object.entries(
      harness.editorCodebook().node?.[PERSON_TYPE]?.variables ?? {},
    ).find(([, variable]) => isBorn(variable))?.[0];
    expect(created).toBeDefined();
    expect(
      Object.values(
        harness.hostCodebook().node?.[PERSON_TYPE]?.variables ?? {},
      ).some(isBorn),
    ).toBe(false);

    const request = await harness.submit();
    expect(
      Object.values(
        harness.hostCodebook().node?.[PERSON_TYPE]?.variables ?? {},
      ).some(isBorn),
    ).toBe(true);
    const prompts = request?.stageDocument.prompts;
    expect((Array.isArray(prompts) ? prompts : [])[1]).toMatchObject({
      text: { 'en-US': 'Where were you born?' },
      variable: created,
    });
  });

  it('refuses a stage that asks nothing', async () => {
    const harness = openEditor();

    await harness.user.click(
      screen.getByRole('button', { name: 'Delete prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete prompt' }),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'Create at least one prompt. A stage with no prompts asks the participant nothing.',
      ),
    ).toBeInTheDocument();
  });
});

describe('a prompt written in more than one language', () => {
  const ENGLISH_AND_SPANISH: ProtocolLocalization = {
    defaultLocale: 'en-US',
    locales: ['en-US', 'es'],
  };

  const openTranslated = (text: LocalizedString) => {
    const { id, type, fields } = loadFixtureStage('geospatial-1');
    return renderStageEditor({
      stage: {
        id,
        type,
        fields: {
          ...fields,
          prompts: [
            {
              id: testId('geospatial-prompt-1'),
              text,
              variable: LOCATION,
            },
          ],
        },
      },
      sections: geospatialSections,
      localization: ENGLISH_AND_SPANISH,
    });
  };

  /** Switches the whole editor to Spanish from inside one prompt's dialog. */
  const editInSpanish = async (
    harness: StageEditorHarness,
    dialog: ReturnType<typeof within>,
  ): Promise<void> => {
    await harness.user.click(
      dialog.getByRole('button', { name: /Editing language/ }),
    );
    await harness.user.click(
      await screen.findByRole('menuitemradio', { name: /^español/ }),
    );
  };

  it('writes only the language being edited, and keeps the other', async () => {
    const harness = openTranslated({
      'en-US': 'Where do you live?',
      'es': '¿Dónde vives?',
    });
    await harness.opened();

    const dialog = await openPrompt(harness, 'Edit prompt');
    await editInSpanish(harness, dialog);
    // A rich-text editor rather than an input: it shows its text.
    const text = dialog.getByRole('textbox', { name: 'Prompt text' });
    expect(text.textContent).toBe('¿Dónde vives?');
    await harness.user.clear(text);
    await harness.user.type(text, '¿Dónde trabajas?');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(request?.stageDocument.prompts).toEqual([
      {
        id: testId('geospatial-prompt-1'),
        text: { 'en-US': 'Where do you live?', 'es': '¿Dónde trabajas?' },
        variable: LOCATION,
      },
    ]);
  });

  /**
   * The preview is what a Spanish-speaking participant would read, and with
   * no Spanish written that is the English — marked as English, so a screen
   * reader does not pronounce it as Spanish.
   */
  it('previews an untranslated prompt in the language it falls back to', async () => {
    const harness = openTranslated({ 'en-US': 'Where do you live?' });
    await harness.opened();

    const dialog = await openPrompt(harness, 'Edit prompt');
    await editInSpanish(harness, dialog);
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const preview = screen.getByText('Where do you live?');
    expect(preview.closest('[lang]')).toHaveAttribute('lang', 'en-US');
  });
});
