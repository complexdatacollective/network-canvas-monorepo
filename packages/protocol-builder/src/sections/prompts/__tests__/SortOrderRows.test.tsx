import { screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { LocalizedInputField } from '../../../fields/LocalizedStringField.tsx';
import type { SortableProperty } from '../../../fields/sortOrderOptions.ts';
import type {
  RowEditorProps,
  RowPreviewProps,
} from '../../../form/rowDialog.tsx';
import { useLocalizedText } from '../../../localization/ProtocolLocalization.tsx';
import { variablesForSubject } from '../../../protocol-context.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import {
  fixtureStageId,
  loadFixtureStage,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type SavedStage,
} from '../../../testing/renderStageEditor.tsx';
import { testId, testVariableId } from '../../../testing/testId.ts';
import PromptsSection from '../../PromptsSection.tsx';
import SortOrderRows from '../SortOrderRows.tsx';

const NICKNAME = testVariableId('nickname');
const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const LAYOUT = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'layout',
);

const SUBJECT = { entity: 'node', type: PERSON } as const;

/** Copy in the fixture protocol's only language, as schema 9 holds it. */
const en = (text: string) => ({ 'en-US': text });

/** The fixture's own person type, minus the named attributes. */
const personWithout = (dropped: readonly string[]): SectionDoc => {
  const person = (
    allInterfaces as unknown as {
      codebook: {
        node: Record<
          string,
          { variables: Record<string, unknown> } & Record<string, unknown>
        >;
      };
    }
  ).codebook.node[PERSON]!;
  return {
    ...person,
    variables: Object.fromEntries(
      Object.entries(person.variables).filter(([id]) => !dropped.includes(id)),
    ),
  } as SectionDoc;
};

/**
 * What a person may be sorted by, as the fixture protocol's codebook defines
 * them.
 *
 * Written out rather than read from the codebook because the question here is
 * what `SortOrderRows` does with the properties it is handed; a family's own
 * section is where "which properties" is decided, and each of the two families
 * that call this component decides it differently. `layout` is included on
 * purpose: it is a real person attribute that nothing can be ordered by, so
 * its absence from the offered options is this component's filtering rather
 * than a shorter list.
 */
const PERSON_PROPERTIES: readonly SortableProperty[] = [
  { value: NAME, label: 'name', type: 'text' },
  { value: AGE, label: 'age', type: 'number' },
  { value: LAYOUT, label: 'layout', type: 'layout' },
];

const SORT_SWITCH = 'Sort unplaced nodes';
const ADD_RULE = 'Add new sort rule';

const sortRows = (
  properties: readonly SortableProperty[] | undefined,
  item: RowEditorProps['item'],
) => (
  <SortOrderRows
    name="sortOrder"
    title={SORT_SWITCH}
    description="Control the order of the stack participants use to position nodes."
    label="Sort rules"
    hint="Rules are applied in order. Use the asterisk to keep the order the nodes were added in."
    addButtonLabel={ADD_RULE}
    emptyStateMessage="No rules yet, so nodes are handed over in the order they were added."
    properties={properties}
    committedRules={item.sortOrder}
  />
);

/**
 * A stand-in for one family's prompt fields, holding a single sort order.
 *
 * The sociogram's shape — one `sortOrder` key on the prompt — because it is
 * the shape that has to work from a section OUTSIDE this folder, and the two
 * bin keys are already exercised by the census and bin sections that own them.
 * Everything else about the prompt is deliberately plain: a failure here
 * should be about the sort rules and nothing else.
 *
 * Parameterised by where the properties come from, because that is a family's
 * decision and the three answers it can give — a fixed list, an empty one, and
 * the live codebook — are all exercised below.
 */
const makeEditor =
  (properties: readonly SortableProperty[] | undefined) =>
  ({ item }: RowEditorProps) => (
    <>
      <Field
        name="text"
        label="Prompt text"
        component={LocalizedInputField}
        required="Enter the question this prompt asks."
      />
      {sortRows(properties, item)}
    </>
  );

const SortOrderPromptEditor = makeEditor(PERSON_PROPERTIES);

/**
 * The same editor reading its properties from the LIVE codebook, the way a
 * real family must, so a collaborator's deletion reaches it while the row
 * dialog is open.
 */
function CodebookPromptEditor({ item }: RowEditorProps) {
  const protocolContext = useProtocolContext();
  const properties = useMemo<readonly SortableProperty[]>(
    () =>
      Object.entries(variablesForSubject(protocolContext, SUBJECT)).map(
        ([id, variable]) => ({
          value: id,
          label: variable.name ?? id,
          ...(typeof variable.type === 'string' ? { type: variable.type } : {}),
        }),
      ),
    [protocolContext],
  );

  return (
    <>
      <Field
        name="text"
        label="Prompt text"
        component={LocalizedInputField}
        required="Enter the question this prompt asks."
      />
      {sortRows(properties, item)}
    </>
  );
}

const CODEBOOK_PROBE = 'Attributes the codebook holds';

/**
 * The person type's attributes as a SUBSCRIBED component sees them.
 *
 * A collaborator's write reaches the protocol at once and the components
 * reading it a microtask later, over the channel. So a test that deletes an
 * attribute and then opens the row dialog has to wait for the deletion to
 * arrive first, or the dialog mounts on the codebook as it was and the deletion
 * lands while it is already open — which is a different case, and the one the
 * tests beside it are about.
 */
function CodebookProbe() {
  const protocolContext = useProtocolContext();
  return (
    <ul aria-label={CODEBOOK_PROBE}>
      {Object.entries(variablesForSubject(protocolContext, SUBJECT)).map(
        ([id, variable]) => (
          <li key={id}>{variable.name ?? id}</li>
        ),
      )}
    </ul>
  );
}

const attributeGone = (attribute: string) =>
  waitFor(() =>
    expect(
      within(screen.getByRole('list', { name: CODEBOOK_PROBE })).queryByText(
        attribute,
      ),
    ).toBeNull(),
  );

function SortOrderPromptPreview({ item }: RowPreviewProps) {
  const localize = useLocalizedText();
  return <span>{localize(item.text).text || 'Empty'}</span>;
}

const sectionsFor = (
  Editor: Parameters<typeof PromptsSection>[0]['PromptEditor'],
) => (
  <PromptsSection
    PromptEditor={Editor}
    PromptPreview={SortOrderPromptPreview}
  />
);

const sections = sectionsFor(SortOrderPromptEditor);

/** The id the fixture's sociogram holds its first prompt under. */
const FIXTURE_PROMPT_ID = (() => {
  const { prompts } = loadFixtureStage('sociogram-1').fields;
  const first: unknown = Array.isArray(prompts) ? prompts[0] : undefined;
  const id: unknown =
    typeof first === 'object' && first !== null
      ? Reflect.get(first, 'id')
      : undefined;
  if (typeof id !== 'string') {
    throw new Error('The fixture sociogram has no prompt id.');
  }
  return id;
})();

/** A sort rule a prompt already holds, under an id of its own. */
const sortRule = (property: string, direction: 'asc' | 'desc') => ({
  id: testId(`sort-rule-${property}`),
  property,
  direction,
});

const RULE = sortRule(AGE, 'desc');

/**
 * A sociogram whose first prompt already has a sort order.
 *
 * Built rather than opened from the fixture: the fixture's sociogram prompts
 * carry no `sortOrder`, and a prompt that already has rules is exactly the
 * case a group defaulting closed would quietly destroy. The rest of the prompt
 * is the fixture's own, so what saves here is a stage the protocol schema
 * accepts.
 */
const seededWith = (
  rules: readonly Record<string, unknown>[],
  Editor: Parameters<
    typeof PromptsSection
  >[0]['PromptEditor'] = SortOrderPromptEditor,
) => ({
  stage: {
    id: fixtureStageId('sociogram-1'),
    type: 'Sociogram' as const,
    fields: {
      label: en('Sociogram'),
      subject: { entity: 'node', type: PERSON },
      background: { concentricCircles: 4, skewedTowardCenter: true },
      behaviours: { automaticLayout: true },
      prompts: [
        {
          id: testId('sociogram-prompt-1'),
          text: en('Place the people who know each other close together'),
          layout: { layoutVariable: LAYOUT },
          sortOrder: rules,
        },
      ],
    },
  },
  sections: sectionsFor(Editor),
});

const seededWithARule = () => seededWith([RULE]);

/**
 * A sort rule left pointing at an attribute a collaborator has since deleted.
 *
 * `SortRuleSchema.property` is `existence: 'unchecked'`, so the protocol keeps
 * this stage rather than refusing it — which is right, because deleting an
 * attribute must not make somebody else's stage unopenable. The editor is what
 * has to say the reference is dangling, and it is `SortOrderRows` that has to
 * say it, so that every family holding a sort order says the same thing.
 */
const ORPHANED_PROPERTY = NICKNAME;

const ORPHANED_OPTION_LABEL = `${ORPHANED_PROPERTY} — this attribute is no longer in the codebook`;

const MISSING_ATTRIBUTE_MESSAGE =
  'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.';

const seededWithAnOrphanedRule = () =>
  seededWith([sortRule(ORPHANED_PROPERTY, 'asc')]);

/**
 * The prompt a save actually committed.
 *
 * Throws on a refused save rather than answering with an empty row: the claim
 * below is that a key is GONE, and a refusal read as an empty prompt would
 * satisfy that claim without the stage ever having been saved.
 */
function savedPrompt(written: SavedStage | null): Record<string, unknown> {
  if (written === null) {
    throw new Error('The stage did not save, so nothing was committed.');
  }
  const [first] = Array.isArray(written.stageDocument.prompts)
    ? written.stageDocument.prompts
    : [];
  if (typeof first !== 'object' || first === null) {
    throw new Error('The saved stage has no prompt to read.');
  }
  return first as Record<string, unknown>;
}

/** Opens the one prompt's row dialog and waits for it. */
const openPrompt = async (
  harness: Readonly<{ user: { click(element: Element): Promise<void> } }>,
) => {
  await harness.user.click(screen.getByRole('button', { name: 'Edit prompt' }));
  await screen.findByRole('dialog');
};

describe('the sort order a prompt carries', () => {
  it('opens switched on, holding the rule the prompt was saved with', async () => {
    const harness = renderStageEditor(seededWithARule());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('dialog');

    await waitFor(() =>
      expect(screen.getByRole('switch', { name: SORT_SWITCH })).toBeChecked(),
    );
    expect(screen.getByRole('combobox', { name: 'Property' })).toHaveValue(AGE);
    expect(screen.getByRole('combobox', { name: 'Direction' })).toHaveValue(
      'desc',
    );
  });

  it('offers the order nodes were added in, and every property but the layout', async () => {
    const harness = renderStageEditor(seededWithARule());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const property = await screen.findByRole('combobox', { name: 'Property' });

    expect(
      [...property.querySelectorAll('option')]
        .map((option) => option.value)
        .filter((value) => value !== ''),
      // `layout` holds a node's position on the canvas, which is not a value
      // one node can be ordered ahead of another by.
    ).toEqual(['*', NAME, AGE]);
    // The property this rule already uses stays on offer, disabled, so a
    // second rule cannot repeat it.
    expect(
      [...property.querySelectorAll('option')].find(
        (option) => option.value === AGE,
      ),
    ).toBeDisabled();
  });

  it('saves a rule the researcher switched the group on to write', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('sociogram-1'),
      sections,
    });

    await harness.user.click(
      screen.getAllByRole('button', { name: 'Edit prompt' })[0]!,
    );
    await screen.findByRole('dialog');
    // The fixture's prompt has no rules, so the group opens closed and there
    // is nothing to add a rule to until it is switched on.
    expect(screen.getByRole('switch', { name: SORT_SWITCH })).not.toBeChecked();

    await harness.user.click(screen.getByRole('switch', { name: SORT_SWITCH }));
    await harness.user.click(
      await screen.findByRole('button', { name: ADD_RULE }),
    );
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      NAME,
    );
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = savedPrompt(await harness.submit());
    expect(saved.sortOrder).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/u),
        property: NAME,
        direction: 'asc',
      },
    ]);
    // The rule went into the prompt it was written in, and changed nothing
    // else the prompt was holding.
    expect(saved.edges).toEqual({ display: [KNOWS], create: KNOWS });
    expect(saved.id).toBe(FIXTURE_PROMPT_ID);
  });

  it('drops the key when the researcher switches the group off', async () => {
    const harness = renderStageEditor(seededWithARule());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: SORT_SWITCH })).toBeChecked(),
    );

    await harness.user.click(screen.getByRole('switch', { name: SORT_SWITCH }));
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = savedPrompt(await harness.submit());
    // Not an empty list: `sortOrder` is optional in the prompt schema, and a
    // prompt that sorts by nothing has to say so by not carrying the key at
    // all. An empty array would round-trip as a configured-but-empty order.
    expect(Object.hasOwn(saved, 'sortOrder')).toBe(false);
    expect(saved.text).toEqual(
      en('Place the people who know each other close together'),
    );
  });

  /**
   * The same answer by the other route. Emptying the list says exactly what
   * switching the group off says — this prompt sorts by nothing in particular —
   * and the two have to spell it the same way, or the second way out of a
   * dangling rule (`MISSING_SORT_PROPERTY_MESSAGE` names both) would leave the
   * prompt carrying the configured-but-empty order the switch-off avoids.
   */
  it('drops the key when the researcher deletes the last rule', async () => {
    const harness = renderStageEditor(seededWithARule());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await removeTheOnlyRule(harness);

    await harness.user.click(
      await screen.findByRole('button', { name: 'Save' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = savedPrompt(await harness.submit());
    expect(Object.hasOwn(saved, 'sortOrder')).toBe(false);
    expect(saved.text).toEqual(
      en('Place the people who know each other close together'),
    );
  });
});

/**
 * Deleting the only rule, through the row's own remove control and the
 * confirmation the list raises for it. Only the confirmation's button is
 * reachable while it is open; the row's own is inert behind it.
 */
async function removeTheOnlyRule(
  harness: Readonly<{ user: { click(element: Element): Promise<void> } }>,
) {
  await harness.user.click(
    await screen.findByRole('button', { name: 'Remove item' }),
  );
  await harness.user.click(
    await screen.findByRole('button', { name: 'Delete item' }),
  );
  await waitFor(() =>
    expect(
      document.querySelectorAll('[data-field-name^="sortOrder["]'),
    ).toHaveLength(0),
  );
}

/**
 * Adds one more rule and fills it in.
 *
 * The new row is appended, so the cells it is filled in through are the LAST
 * of each column: named by position rather than by index, because a query by
 * accessible name answers with every row's cell and the one just added is the
 * only one this is about.
 */
async function addSortRule(
  harness: Readonly<{ user: ReturnType<typeof userEvent.setup> }>,
  property: string,
  direction: string,
) {
  const before = screen.queryAllByRole('combobox', { name: 'Property' }).length;
  await harness.user.click(
    await screen.findByRole('button', { name: ADD_RULE }),
  );
  await waitFor(() =>
    expect(screen.getAllByRole('combobox', { name: 'Property' })).toHaveLength(
      before + 1,
    ),
  );
  await harness.user.selectOptions(
    screen.getAllByRole('combobox', { name: 'Property' }).at(-1)!,
    property,
  );
  await harness.user.selectOptions(
    screen.getAllByRole('combobox', { name: 'Direction' }).at(-1)!,
    direction,
  );
}

/**
 * A rule whose attribute has been deleted still has to be readable, fixable,
 * and impossible to save as it stands.
 *
 * Handled by `SortOrderRows` rather than by any one family: the schema keeps
 * such a rule on purpose, so every family holding a sort order inherits the
 * same dangling reference.
 */
describe('a sort rule pointing at an attribute the codebook has lost', () => {
  it('shows the rule, naming the attribute it can no longer find', async () => {
    const harness = renderStageEditor(seededWithAnOrphanedRule());

    await openPrompt(harness);

    // The cell renders from the option list, so an id no option carries leaves
    // the control blank while the value behind it is still there and still
    // saved. The researcher then has an empty required cell and no way to find
    // out what it points at.
    const property = await screen.findByRole('combobox', { name: 'Property' });
    expect(property).toHaveValue(ORPHANED_PROPERTY);
    expect(
      within(property).getByRole('option', { name: ORPHANED_OPTION_LABEL }),
    ).toBeDisabled();
  });

  /**
   * The half a family could not do for itself.
   *
   * The option getter disables an option a rule already names, and while the
   * orphan IS named that looks like enough. It is not: point the rule at
   * something else and the id becomes selectable, so the researcher can put
   * the dangling reference straight back — and this time on purpose.
   */
  it('keeps the deleted attribute unselectable once the rule points elsewhere', async () => {
    const harness = renderStageEditor(seededWithAnOrphanedRule());

    await openPrompt(harness);
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      NAME,
    );

    expect(
      within(screen.getByRole('combobox', { name: 'Property' })).getByRole(
        'option',
        { name: ORPHANED_OPTION_LABEL },
      ),
    ).toBeDisabled();
  });

  it('refuses the save, and says which way out there is', async () => {
    const harness = renderStageEditor(seededWithAnOrphanedRule());

    await openPrompt(harness);
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    // Not "every row needs a value in each column": the row HAS a value in
    // each column, and being told to fill in a cell that already looks filled
    // in leaves the researcher nothing to do.
    await screen.findByText(MISSING_ATTRIBUTE_MESSAGE);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * A disabled option is not capacity.
   *
   * Once the dangling rule is pointed somewhere else, its old property stays
   * on offer permanently disabled — that is the whole point of it — so the
   * option list is one longer than the set of properties a rule may actually
   * be pointed at. Counted as capacity, the add action survives every
   * selectable property being used, and the row it then adds has no enabled
   * choice in its property column: a required cell the researcher cannot fill,
   * which holds the dialog shut until they delete the row they were just
   * offered.
   */
  it('stops offering rules once every selectable property is used', async () => {
    const harness = renderStageEditor(seededWithAnOrphanedRule());

    await openPrompt(harness);
    // The repoint is what leaves the deleted attribute standing as an option
    // no rule can be pointed at.
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      NAME,
    );
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );

    // `*`, `name` and `age` are everything a rule may be pointed at here —
    // `layout` is filtered out, and the deleted attribute is disabled — so
    // three rules is the whole prompt.
    await addSortRule(harness, AGE, 'desc');
    await addSortRule(harness, '*', 'asc');

    expect(screen.getAllByRole('combobox', { name: 'Property' })).toHaveLength(
      3,
    );
    expect(screen.queryByRole('button', { name: ADD_RULE })).toBeNull();
  });

  it('saves once the rule has been pointed at an attribute that exists', async () => {
    const harness = renderStageEditor(seededWithAnOrphanedRule());

    await openPrompt(harness);
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      NAME,
    );
    // Choosing a property clears the direction behind it, because each column
    // narrows the next one's options.
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = savedPrompt(await harness.submit());
    expect(saved.sortOrder).toEqual([
      { ...sortRule(ORPHANED_PROPERTY, 'asc'), property: NAME },
    ]);
  });
});

/**
 * A subject with nothing to sort by, which is a real state rather than a state
 * of not knowing yet: a node type whose attributes have all been deleted, or an
 * external data file the roster reads one column out of.
 *
 * Reading an empty property list as "the caller does not know yet" took the
 * orphan option, the refusal and the label away all at once, and did it exactly
 * where every rule the prompt holds is certainly dangling.
 */
describe('a subject with nothing to sort by', () => {
  const seeded = () =>
    seededWith([sortRule(ORPHANED_PROPERTY, 'asc')], makeEditor([]));

  it('still shows what the rule points at', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);
    const property = await screen.findByRole('combobox', { name: 'Property' });
    expect(property).toHaveValue(ORPHANED_PROPERTY);
    expect(
      within(property).getByRole('option', { name: ORPHANED_OPTION_LABEL }),
    ).toBeDisabled();
  });

  it('still refuses the save', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText(MISSING_ATTRIBUTE_MESSAGE);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * The control on the other side of the same distinction: a family that does
   * not know its properties yet says so with `undefined`, and there nothing is
   * judged — a prompt whose stage has not been told what it collects would
   * otherwise have every rule it holds reported as dangling.
   */
  it('judges nothing while the family does not know its properties yet', async () => {
    const harness = renderStageEditor(
      seededWith([sortRule(ORPHANED_PROPERTY, 'asc')], makeEditor(undefined)),
    );

    await openPrompt(harness);
    await screen.findByRole('combobox', { name: 'Property' });
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(MISSING_ATTRIBUTE_MESSAGE)).toBeNull();
  });
});

/**
 * The codebook moving while the row dialog is open.
 *
 * The refusal is a `custom` field rule, and `useField` memoises the REGISTERED
 * validation on a `JSON.stringify` of the validation props — which drops a
 * function-valued `schema` entirely, so a rule rebuilt to judge against
 * something that has changed serialises to the key it already had. The
 * registered function reads its props through a ref when validation RUNS for
 * exactly this reason; without that, the display half followed the codebook
 * (the option is relabelled and disabled) while the blocking half stayed at
 * whatever was true when the field mounted, in both directions.
 */
describe('a collaborator deletes the attribute while the dialog is open', () => {
  const seeded = () => {
    const opened = seededWith([sortRule(AGE, 'desc')], CodebookPromptEditor);
    return {
      ...opened,
      sections: (
        <>
          {opened.sections}
          <CodebookProbe />
        </>
      ),
    };
  };

  const expectDeletedOption = async () => {
    await waitFor(() =>
      expect(
        within(screen.getByRole('combobox', { name: 'Property' })).getByRole(
          'option',
          {
            name: `${AGE} — this attribute is no longer in the codebook`,
          },
        ),
      ).toBeDisabled(),
    );
  };

  it('refuses the save the rule has just been orphaned by', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);
    expect(
      await screen.findByRole('combobox', { name: 'Property' }),
    ).toHaveValue(AGE);

    harness.receiveCodebookUpdate({ node: { [PERSON]: personWithout([AGE]) } });
    await expectDeletedOption();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(MISSING_ATTRIBUTE_MESSAGE);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * The same freeze from the other side, and the reason it is the REGISTERED
   * rule rather than an unrun one: put the attribute back while the dialog is
   * open and a frozen refusal goes on refusing a rule that is good again, with
   * the row the researcher is told to fix looking fixed.
   */
  it('stops refusing once the attribute is back', async () => {
    const harness = renderStageEditor(seeded());

    harness.receiveCodebookUpdate({ node: { [PERSON]: personWithout([AGE]) } });
    await attributeGone(AGE);
    await openPrompt(harness);
    // Armed: the rule is dangling and the editor says so.
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(MISSING_ATTRIBUTE_MESSAGE);

    harness.receiveCodebookUpdate({ node: { [PERSON]: personWithout([]) } });
    await waitFor(() =>
      expect(
        within(screen.getByRole('combobox', { name: 'Property' })).getByRole(
          'option',
          { name: 'age' },
        ),
      ).toBeInTheDocument(),
    );

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(savedPrompt(await harness.submit()).sortOrder).toEqual([
      sortRule(AGE, 'desc'),
    ]);
  });

  /**
   * The rule the researcher is holding, rather than the one the prompt was
   * opened on.
   *
   * A dialog's rules are the researcher's to change while it is open, and a
   * collaborator's deletion lands against what they have now. Judged against
   * the opened-on prompt alone, a rule pointed at an attribute that is deleted
   * a moment later is a reference nothing reports: the option list drops it,
   * the cell goes blank, and the prompt saves the reference the researcher has
   * just made broken.
   */
  it('refuses the rule the researcher pointed at an attribute deleted after', async () => {
    const harness = renderStageEditor(
      seededWith([sortRule(NAME, 'desc')], CodebookPromptEditor),
    );

    await openPrompt(harness);
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      AGE,
    );
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );

    harness.receiveCodebookUpdate({ node: { [PERSON]: personWithout([AGE]) } });
    await expectDeletedOption();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(MISSING_ATTRIBUTE_MESSAGE);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // And the cell still says what it points at, which is the other half of
    // the same rule: a blank required cell the researcher cannot read is what
    // sends the dangling reference back into the protocol.
    expect(screen.getByRole('combobox', { name: 'Property' })).toHaveValue(AGE);
  });

  /**
   * The control: the same deletion applied BEFORE the dialog opens was always
   * refused, which is what pins the two above on the moment the rule was built
   * rather than on the rule.
   */
  it('control: the same deletion before the dialog opens is refused', async () => {
    const harness = renderStageEditor(seeded());

    harness.receiveCodebookUpdate({ node: { [PERSON]: personWithout([AGE]) } });
    await attributeGone(AGE);
    await openPrompt(harness);

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(MISSING_ATTRIBUTE_MESSAGE);
  });
});

/**
 * A rule naming an attribute the codebook still HAS and nothing can be ordered
 * by — a node's position on the canvas, or an attribute a collaborator has
 * since retyped as one.
 *
 * The same failure as a deleted attribute, reached from the other side: the
 * property is filtered out of what the rule may choose, so the cell renders
 * blank while the value behind it is untouched and saves itself straight back.
 * It is a different thing to tell the researcher, though — the attribute is
 * there, it simply cannot put one node ahead of another.
 */
describe('a sort rule pointing at an attribute nothing can be ordered by', () => {
  const UNSORTABLE_OPTION_LABEL =
    'layout — this attribute cannot be used to sort';

  const UNSORTABLE_ATTRIBUTE_MESSAGE =
    'This rule points at an attribute that cannot be used to sort. Choose another or delete the rule.';

  const seeded = () => seededWith([sortRule(LAYOUT, 'asc')]);

  it('shows the rule, naming the attribute it cannot sort by', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);

    const property = await screen.findByRole('combobox', { name: 'Property' });
    expect(property).toHaveValue(LAYOUT);
    expect(
      within(property).getByRole('option', { name: UNSORTABLE_OPTION_LABEL }),
    ).toBeDisabled();
  });

  it('refuses the save, and says which way out there is', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    // Not the deleted-attribute sentence: the attribute is in the codebook,
    // and being told to look for something that is there leaves the researcher
    // nothing to do.
    await screen.findByText(UNSORTABLE_ATTRIBUTE_MESSAGE);
    expect(screen.queryByText(MISSING_ATTRIBUTE_MESSAGE)).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('saves once the rule has been pointed at something sortable', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      NAME,
    );
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(savedPrompt(await harness.submit()).sortOrder).toEqual([
      { ...sortRule(LAYOUT, 'asc'), property: NAME },
    ]);
  });

  /**
   * And it stays unchoosable once the rule points elsewhere, for the reason a
   * deleted attribute does: the getter only disables the option a rule already
   * names, so the researcher could otherwise put the unsortable reference back
   * on purpose.
   */
  it('keeps the unsortable attribute unselectable once the rule points elsewhere', async () => {
    const harness = renderStageEditor(seeded());

    await openPrompt(harness);
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Property' }),
      NAME,
    );

    expect(
      within(screen.getByRole('combobox', { name: 'Property' })).getByRole(
        'option',
        { name: UNSORTABLE_OPTION_LABEL },
      ),
    ).toBeDisabled();
  });
});
