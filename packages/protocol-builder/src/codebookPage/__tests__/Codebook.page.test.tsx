import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { interviewCategoricalAttribute } from '@codaco/protocol-builder-core/testing/categoricalDynamicAttribute';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import { createCodebookView } from '../codebookView.ts';
import {
  developmentProtocol,
  personAttributeId,
  typeId,
} from './developmentProtocol.ts';
import {
  querySection,
  renderCodebook,
  sectionNamed,
} from './renderCodebook.tsx';

const PERSON = typeId('node', 'person');
const SPARE_TYPE = '5f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';
const SHORT_NAME = '6f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';
const GREETING = '7f1c2a4e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';

const AGE_GROUP = testId('dynamic/age group');
const CHILD = testId('option/child');

const ADULT = testId('option/adult');

/** Gives the interview a dynamic attribute whose value is “Child” or “Adult”. */
const withInterviewAttribute = (protocol: CurrentProtocol) => {
  protocol.codebook.interview = interviewCategoricalAttribute({
    id: AGE_GROUP,
    name: 'Age group',
    options: [
      { id: CHILD, value: 'child', label: { en: 'Child' } },
      { id: ADULT, value: 'adult', label: { en: 'Adult' } },
    ],
    nodeType: PERSON,
  });
};

/** Gives the person type and the participant a dynamic attribute each. */
const withDynamicAttributes = (protocol: CurrentProtocol) => {
  const person = protocol.codebook.node?.[PERSON];
  if (person === undefined) throw new Error('No person type.');
  person.dynamicAttributes = {
    [SHORT_NAME]: {
      name: 'Short name',
      type: 'number',
      value: { number: 3 },
    },
  };
  protocol.codebook.ego = {
    ...protocol.codebook.ego,
    dynamicAttributes: {
      [GREETING]: {
        name: 'Greeting',
        type: 'number',
        value: { number: 3 },
      },
    },
  };
};

const rowOf = (name: string) => {
  const row = screen.getByRole('button', { name }).closest('tr');
  if (row === null) throw new Error(`No row for “${name}”.`);
  return row;
};
const attributeRow = (name: string) => rowOf(`Edit attribute ${name}`);
const nav = () => screen.getByRole('navigation', { name: 'Codebook sections' });
const entry = (name: RegExp) => within(nav()).getByRole('button', { name });
const marked = () => nav().querySelector('[aria-current="location"]');
const search = () =>
  screen.getByRole('searchbox', { name: 'Search the codebook' });
const nameField = () => screen.getByRole('textbox', { name: 'Attribute name' });
const queryNameField = () =>
  screen.queryByRole('textbox', { name: 'Attribute name' });
const question = (name: string) => screen.findByRole('dialog', { name });

const attributeOf = (
  { codebook }: Pick<ReturnType<typeof renderCodebook>, 'codebook'>,
  id: string,
) => codebook().node?.[PERSON]?.variables?.[id];

describe('dynamic attributes', () => {
  it('are rows of the type or the participant that they belong to', () => {
    renderCodebook({ prepare: withDynamicAttributes });

    for (const [section, name] of [
      ['person', 'Edit dynamic attribute Short name'],
      ['Ego', 'Edit dynamic attribute Greeting'],
    ] as const) {
      const row = rowOf(name);
      expect(sectionNamed(section)).toContainElement(row);
      expect(
        within(row).getByText('(dynamic attribute, type: Number)'),
      ).toHaveAttribute('lang', 'en');
      // What the value is, in place of validation rules, which it cannot have.
      expect(row).toHaveTextContent('Value: 3');
      expect(within(row).queryByText('No validation')).not.toBeInTheDocument();
    }
    expect(rowOf('Edit the label of person')).toHaveTextContent(
      'Shown on every node of this type',
    );
    expect(rowOf('Edit dynamic attribute Short name')).toHaveTextContent(
      'Not used',
    );
  });

  it('are listed after the label, which is not one of them, and the attributes', () => {
    renderCodebook({ prepare: withDynamicAttributes });

    const rows = within(sectionNamed('person')).getAllByRole('rowheader');
    const label = rowOf('Edit the label of person');
    expect(label).toContainElement(rows[0] ?? null);
    expect(within(label).getByText('(label)')).toHaveAttribute('lang', 'en');
    expect(rows.at(-1)).toHaveTextContent(/^Short name/);
  });

  it('count as attributes, and the summary says how many there are', () => {
    renderCodebook({ prepare: withDynamicAttributes });

    // 23 attributes and the one added. The label is not an attribute.
    expect(sectionNamed('person')).toHaveTextContent(
      '24 attributes (1 dynamic)',
    );
    expect(entry(/^person/)).toHaveTextContent('24');
  });

  it('say that the value is not complete while a part of it is missing', () => {
    renderCodebook({
      prepare: ({ codebook }) => {
        codebook.interview = {
          dynamicAttributes: {
            [AGE_GROUP]: {
              name: 'Age group',
              type: 'number',
              value: {
                value: dynamicValueNameFor({
                  kind: 'function',
                  id: testId('function/gone'),
                }),
              },
            },
          },
        };
      },
    });

    expect(
      within(rowOf('Edit dynamic attribute Age group')).getByText(
        'The value is not complete',
      ),
    ).toHaveAttribute('lang', 'en');
  });

  it('are found by the search', async () => {
    const { user } = renderCodebook({ prepare: withDynamicAttributes });

    await user.type(search(), 'short na');

    expect(rowOf('Edit dynamic attribute Short name')).toBeInTheDocument();
    expect(querySection('Ego')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit the label of person' }),
    ).not.toBeInTheDocument();
  });
});

describe('the ego', () => {
  it('has a section that names itself, and is called nothing else', () => {
    renderCodebook({ prepare: withDynamicAttributes });

    expect(
      within(nav())
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Node types', 'Edge types']);
    expect(entry(/^Ego/)).toBeInTheDocument();
    const section = sectionNamed('Ego');
    expect(section.querySelector('h2 + p')).toHaveTextContent(/^\d+ attribute/);
    expect(section).not.toHaveTextContent('Participant');
  });
});

describe('the interview', () => {
  it('has a section between the edge types and the layouts, with its dynamic attributes', () => {
    renderCodebook({ prepare: withInterviewAttribute });

    const names = within(nav())
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(names.slice(-2)).toEqual([
      expect.stringMatching(/^Interview/),
      expect.stringMatching(/^Layouts/),
    ]);
    const section = sectionNamed('Interview');
    expect(section).toHaveTextContent(
      'Values about the whole interview · 1 dynamic attribute · not used',
    );
    const row = rowOf('Edit dynamic attribute Age group');
    expect(section).toContainElement(row);
    expect(row).toHaveTextContent('Value: Child or Adult');
  });

  it('has a section when it has no dynamic attributes, and cannot be given other attributes', () => {
    renderCodebook();

    const section = sectionNamed('Interview');
    expect(section).toHaveTextContent('0 dynamic attributes');
    expect(section).toHaveTextContent('No dynamic attributes.');
    // It says that nothing uses it only where there is something to use.
    expect(section).not.toHaveTextContent(/not used/i);
    expect(
      within(section).queryByRole('button', { name: 'Add attribute' }),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByRole('button', { name: /^Delete/ }),
    ).not.toBeInTheDocument();
  });

  it('is found by the label of an option of a dynamic attribute', async () => {
    const { user } = renderCodebook({ prepare: withInterviewAttribute });

    await user.type(search(), 'child');

    // The row says which option, because its name does not.
    expect(
      screen.getByRole('button', { name: 'Edit dynamic attribute Age group' }),
    ).toHaveAccessibleDescription('Option: Child');
    expect(querySection('Layouts')).not.toBeInTheDocument();
  });

  it('is named by what its dynamic attributes count', async () => {
    const { user } = renderCodebook({ prepare: withInterviewAttribute });

    await user.click(
      within(sectionNamed('person')).getByRole('button', { name: /^used in/ }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Used in' }),
    ).toHaveTextContent(
      'Used in the interview’s dynamic attribute “Age group”',
    );
  });

  it('says that the built-in wording shows a dynamic attribute', () => {
    renderCodebook({
      prepare: (protocol) => {
        withInterviewAttribute(protocol);
        const shown = dynamicValueNameFor({
          kind: 'interviewDynamicAttribute',
          id: AGE_GROUP,
        });
        protocol.interfaceText = {
          navigation: { back: { en: `Back {${shown}}` } },
        };
      },
    });

    expect(rowOf('Edit dynamic attribute Age group')).toHaveTextContent(
      'Used in the interview wording',
    );
  });
});

describe('the table', () => {
  it('describes an attribute in words', () => {
    renderCodebook();

    const cells = within(attributeRow('contactFreq'))
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
    expect(cells).toEqual(['None', '2 stages']);
    expect(attributeRow('discussType')).toHaveTextContent(
      /Required, Minimum number.*: 1/,
    );
    expect(
      within(attributeRow('advice_friend')).getByText(
        '(attribute type: Boolean)',
      ),
    ).toHaveAttribute('lang', 'en');
    expect(
      within(attributeRow('advice_friend')).getByText('Not used'),
    ).toBeInTheDocument();
  });

  it('closes and opens a section', async () => {
    const { user } = renderCodebook();
    const disclosure = screen.getByRole('button', { name: 'person' });

    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    await user.click(disclosure);
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('button', { name: 'Edit attribute contactFreq' }),
    ).not.toBeInTheDocument();
    await user.click(disclosure);
    expect(attributeRow('contactFreq')).toBeInTheDocument();
  });

  it('lists what uses a type, from the words that say how much does', async () => {
    const { user } = renderCodebook();
    const trigger = within(sectionNamed('person')).getByRole('button', {
      name: 'used in 18 stages',
    });

    await user.click(trigger);
    const uses = await screen.findByRole('dialog', { name: 'Used in' });
    expect(within(uses).getByRole('link', { name: 'Narrative' })).toBeVisible();
    // A place that is not a stage, which has no page of its own.
    expect(uses).toHaveTextContent(
      'Used in the allowed connections of “visits”',
    );

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();
  });

  it('asks the host for the stage that a use names', async () => {
    const { host, user } = renderCodebook();
    await user.click(
      within(sectionNamed('person')).getByRole('button', {
        name: 'used in 18 stages',
      }),
    );
    const uses = await question('Used in');

    await user.click(within(uses).getByRole('link', { name: 'Narrative' }));

    const narrative = developmentProtocol.stages.find(
      ({ label }) => label === 'Narrative',
    );
    expect(host.places).toEqual([{ page: 'stage', stageId: narrative?.id }]);
  });

  it('opens the list of uses while the pointer is over the words, without taking focus', async () => {
    const { user } = renderCodebook();
    search().focus();

    await user.hover(
      within(sectionNamed('Ego')).getByRole('button', { name: /^used in/ }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Used in' }),
    ).toBeVisible();
    expect(search()).toHaveFocus();
  });

  it('says that only the codebook uses a type, and where', async () => {
    const { user } = renderCodebook({
      prepare: ({ codebook }) => {
        codebook.node = {
          ...codebook.node,
          [SPARE_TYPE]: {
            name: 'spare',
            color: 'node-color-seq-1',
            label: { en: 'Spare' },
            shape: { default: 'circle' },
          },
        };
        const [edge] = Object.values(codebook.edge ?? {});
        if (edge === undefined) throw new Error('No edge type.');
        edge.endpointRules = [{ sourceType: SPARE_TYPE, targetType: PERSON }];
      },
    });

    await user.click(
      within(sectionNamed('spare')).getByRole('button', {
        name: 'used in the codebook only',
      }),
    );
    const uses = await screen.findByRole('dialog', { name: 'Used in' });
    expect(uses).toHaveTextContent(/Used in the allowed connections of/);
    expect(within(uses).queryByRole('link')).not.toBeInTheDocument();
  });

  it('has plain words where nothing uses a type', () => {
    renderCodebook({
      prepare: ({ codebook }) => {
        codebook.edge = {
          ...codebook.edge,
          [SPARE_TYPE]: { name: 'spare', color: 'edge-color-seq-1' },
        };
      },
    });
    const spare = within(sectionNamed('spare'));

    expect(spare.getByText('not used')).toBeInTheDocument();
    expect(spare.queryByRole('button', { name: /used/ })).toBeNull();
    const deleteType = spare.getByRole('button', { name: 'Delete type spare' });
    expect(deleteType).toBeEnabled();
    expect(deleteType).not.toHaveAttribute('aria-disabled');
  });

  it('shows the whole of a name that is cut short', async () => {
    const { user } = renderCodebook();
    const button = screen.getByRole('button', {
      name: 'Edit attribute contactFreq',
    });
    // jsdom has no layout, so the name is made too wide.
    const name = button.querySelector<HTMLElement>('[dir]');
    if (name === null) throw new Error('The button has no name in it.');

    vi.spyOn(name, 'scrollWidth', 'get').mockReturnValue(200);
    vi.spyOn(name, 'clientWidth', 'get').mockReturnValue(100);
    await user.hover(button);

    expect(await screen.findByRole('tooltip')).toHaveTextContent('contactFreq');
  });

  it('says what to remove first on a delete button that is not available', async () => {
    const { user } = renderCodebook();
    const deleteButton = (section: string) =>
      within(sectionNamed(section)).getByRole('button', {
        name: `Delete type ${section}`,
      });

    // Used in stages and in the allowed connections of an edge type.
    const person = deleteButton('person');
    const reason =
      'To delete this type, first remove it from everything that uses it.';
    expect(person).toHaveAttribute('aria-disabled', 'true');
    expect(person).toHaveAccessibleDescription(reason);
    expect(deleteButton('family member')).toHaveAccessibleDescription(
      'To delete this type, first remove it from the stages that use it.',
    );
    expect(
      within(sectionNamed('Ego')).queryByRole('button', { name: /^Delete/ }),
    ).not.toBeInTheDocument();

    await user.hover(person);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
    await user.unhover(person);
    await waitFor(() =>
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument(),
    );

    // From the keyboard: the button before it, and then on.
    within(sectionNamed('person'))
      .getByRole('button', { name: 'Edit type person' })
      .focus();
    await user.tab();
    expect(person).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);

    await user.keyboard('{Enter}');
    await user.click(person);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says what to remove first in place of the delete button of an attribute that is in use', async () => {
    const { user } = renderCodebook();

    await user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    expect(
      screen.queryByRole('button', { name: 'Delete attribute' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'To delete this attribute, first remove it from the stages listed under “Used in”.',
      ),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Edit attribute advice_friend' }),
    );
    expect(
      screen.getByRole('button', { name: 'Delete attribute' }),
    ).toBeEnabled();
  });

  it('shows no disabled delete button', () => {
    renderCodebook();

    for (const button of screen.getAllByRole('button', { name: /^Delete/ })) {
      expect(button).toBeEnabled();
    }
  });
});

describe('the list of sections', () => {
  it('moves to a section, opens it, gives it the focus and marks its entry', async () => {
    const { user } = renderCodebook();
    const disclosure = screen.getByRole('button', { name: 'venue' });
    await user.click(disclosure);
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    const section = sectionNamed('venue');
    let clearance = '';
    const scrollIntoView = vi.fn<(options?: ScrollIntoViewOptions) => void>(
      () => {
        clearance = section.style.scrollMarginTop;
      },
    );
    section.scrollIntoView = scrollIntoView;

    await user.click(entry(/^venue/));

    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    // Clear of the navigation bar and of the column headings under it.
    expect(clearance).toMatch(
      /--protocol-builder-covered-top.*--codebook-headings-height/,
    );
    expect(marked()).toBe(entry(/^venue/));
  });

  it('marks the section that has scrolled up to the headings, but keeps a chosen one marked while the page moves to it', async () => {
    const { user } = renderCodebook();
    // The sections are laid out one after another, 1000 pixels tall.
    let scrolled = 0;
    const bodies = [...document.querySelectorAll('tbody')];
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const index = bodies.indexOf(this as HTMLTableSectionElement);
        const top = index === -1 ? 0 : 100 + index * 1000 - scrolled;
        return new DOMRect(0, top, 1000, index === -1 ? 50 : 1000);
      },
    );
    const scrollTo = async (position: number) => {
      scrolled = position;
      fireEvent.scroll(document);
      await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    };

    await scrollTo(1500);
    await waitFor(() => expect(marked()).toBe(entry(/^person/)));

    // The page cannot scroll as far as the last section.
    await user.click(entry(/^Layouts/));
    await scrollTo(3500);
    expect(marked()).toBe(entry(/^Layouts/));

    // The researcher scrolls on.
    fireEvent.wheel(document);
    await scrollTo(1500);
    await waitFor(() => expect(marked()).toBe(entry(/^person/)));
    vi.restoreAllMocks();
  });
});

describe('the search and the unused filter', () => {
  it('list what matches the name of a type, an attribute or an option, and hide the rest', async () => {
    const { user } = renderCodebook();

    // An option of discussType.
    await user.type(search(), 'weather');
    // The row says so, because its name does not.
    expect(attributeRow('discussType')).toHaveTextContent(/Option: .*weather/i);
    expect(
      screen.queryByRole('button', { name: 'Edit attribute contactFreq' }),
    ).not.toBeInTheDocument();
    expect(
      within(nav())
        .getAllByRole('heading')
        .map(({ textContent }) => textContent),
    ).toEqual(['Node types']);
    expect(
      screen.getByText('Attributes and layouts found: 1. Sections shown: 1.'),
    ).toBeInTheDocument();

    // Every attribute of a type whose name matches.
    await user.clear(search());
    await user.type(search(), 'family_edge');
    expect(
      within(sectionNamed('family_edge')).getAllByRole('rowheader'),
    ).toHaveLength(3);
  });

  it('say when nothing matches', async () => {
    const { user } = renderCodebook();

    await user.type(search(), 'zzz');

    expect(screen.getByText('Nothing matches your search.')).toBeVisible();
    expect(screen.getByText('Nothing matches')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    expect(within(nav()).queryByRole('heading')).not.toBeInTheDocument();
  });

  it('narrow the page to what nothing uses, which is counted beside the filter', async () => {
    const { user } = renderCodebook({ prepare: withDynamicAttributes });

    // Seven attributes, two layouts, and the two dynamic attributes added here.
    expect(
      screen.getByRole('checkbox', { name: 'Show unused only' }).parentElement,
    ).toHaveTextContent('11 unused attributes and layouts');
    await user.click(
      screen.getByRole('checkbox', { name: 'Show unused only' }),
    );

    expect(attributeRow('advice_friend')).toBeInTheDocument();
    expect(rowOf('Edit dynamic attribute Short name')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit attribute contactFreq' }),
    ).not.toBeInTheDocument();
    // Every node shows its label, so it is never unused.
    expect(
      screen.queryByRole('button', { name: 'Edit the label of person' }),
    ).not.toBeInTheDocument();
  });

  it('keep the label of a type that matches while one of its attributes is open', async () => {
    const { user } = renderCodebook();
    await user.type(search(), 'person');
    await user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );

    expect(nameField()).toBeInTheDocument();
    expect(rowOf('Edit the label of person')).toBeInTheDocument();
  });

  it('are as they were when the page is opened again', async () => {
    const view = createCodebookView();
    const { user, unmount } = renderCodebook({ view });
    await user.type(search(), 'advice_friend');
    await user.click(
      screen.getByRole('checkbox', { name: 'Show unused only' }),
    );
    unmount();

    renderCodebook({ view });

    expect(search()).toHaveValue('advice_friend');
    expect(
      screen.getByRole('checkbox', { name: 'Show unused only' }),
    ).toBeChecked();
  });
});

describe('editing an attribute in its row', () => {
  it('shows the options that an interface sets, and leaves them alone', async () => {
    const { user, codebook } = renderCodebook();
    const options = () =>
      Object.values(codebook().edge ?? {})
        .flatMap(({ variables }) => Object.values(variables ?? {}))
        .find(({ name }) => /^(relationshipKind|kinship)$/.test(name));
    const before = options();
    await user.click(
      screen.getByRole('button', { name: 'Edit attribute relationshipKind' }),
    );

    // Shown as a table, with nothing to change or remove them with.
    const row = screen
      .getByRole('button', { name: 'Edit attribute relationshipKind' })
      .closest('tr')?.nextElementSibling;
    if (!(row instanceof HTMLElement)) throw new Error('No open row.');
    expect(
      within(row).getByRole('cell', { name: 'biological' }),
    ).toBeInTheDocument();
    expect(within(row).getAllByRole('textbox')).toEqual([
      screen.getByRole('textbox', { name: 'Attribute name' }),
      ...within(row).queryAllByRole('textbox', { name: /^Attribute type/ }),
    ]);

    const name = screen.getByRole('textbox', { name: 'Attribute name' });
    await user.clear(name);
    await user.type(name, 'kinship');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(options()?.name).toBe('kinship'));
    expect(options()).toEqual({ ...before, name: 'kinship' });
  });

  const rename = async (
    { user }: Pick<ReturnType<typeof renderCodebook>, 'user'>,
    name: string,
  ) => {
    await user.clear(nameField());
    await user.type(nameField(), name);
  };

  it('saves the change and closes the row', async () => {
    const page = renderCodebook();
    await page.user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    await rename(page, 'favourites');
    await page.user.click(screen.getByRole('button', { name: 'Save changes' }));

    const row = await screen.findByRole('button', {
      name: 'Edit attribute favourites',
    });
    await waitFor(() => expect(row).toHaveAttribute('aria-expanded', 'false'));
    expect(attributeOf(page, personAttributeId('contactFreq'))?.name).toBe(
      'favourites',
    );
    expect(row).toHaveFocus();
  });

  it('opens from anywhere in the row, and from the keyboard', async () => {
    const { user } = renderCodebook();
    await user.click(within(attributeRow('contactFreq')).getByText('2 stages'));
    expect(nameField()).toHaveValue('contactFreq');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(queryNameField()).not.toBeInTheDocument());
    screen.getByRole('button', { name: 'Edit attribute contactType' }).focus();
    await user.keyboard('{Enter}');
    expect(nameField()).toHaveValue('contactType');
  });

  it('refuses a name that another attribute has', async () => {
    const page = renderCodebook();
    await page.user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    await rename(page, 'discussType');
    await page.user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(nameField()).toBeInvalid());
    expect(attributeOf(page, personAttributeId('contactFreq'))?.name).toBe(
      'contactFreq',
    );
  });

  it('opens one row at a time, and asks nothing when there is nothing to lose', async () => {
    const { user } = renderCodebook();
    await user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Edit attribute contactType' }),
    );

    expect(nameField()).toHaveValue('contactType');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['opening another row', 'Edit attribute contactType'],
    ['closing the row', 'Edit attribute contactFreq'],
    ['closing the section', 'person'],
    ['cancelling', 'Cancel'],
  ])('asks before %s discards changes', async (_action, control) => {
    const page = renderCodebook();
    await page.user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    await rename(page, 'favourites');

    await page.user.click(screen.getByRole('button', { name: control }));
    await page.user.click(
      within(await question('Discard your changes?')).getByRole('button', {
        name: 'Keep editing',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(nameField()).toHaveValue('favourites');

    await page.user.click(screen.getByRole('button', { name: control }));
    await page.user.click(
      within(await question('Discard your changes?')).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    await waitFor(() =>
      expect(queryNameField()?.getAttribute('value')).not.toBe('favourites'),
    );
    expect(attributeOf(page, personAttributeId('contactFreq'))?.name).toBe(
      'contactFreq',
    );
  });

  it('keeps unsaved changes on the page whatever is searched for', async () => {
    const page = renderCodebook();
    await page.user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    await rename(page, 'favourites');

    await page.user.type(search(), 'weather');

    expect(nameField()).toHaveValue('favourites');
    expect(attributeRow('discussType')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit attribute contactType' }),
    ).not.toBeInTheDocument();
  });

  it('fixes the type of an attribute that is in use, and says why', async () => {
    const { user } = renderCodebook();
    const reason = 'The type can’t be changed while the attribute is in use.';

    await user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Attribute type' }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Edit attribute advice_friend' }),
    );
    expect(screen.queryByText(reason)).not.toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Attribute type' }),
    ).toBeEnabled();
  });

  it('does not offer to edit options that a stage manages', async () => {
    const { user } = renderCodebook();

    await user.click(
      screen.getByRole('button', { name: 'Edit attribute genderIdentity' }),
    );

    expect(
      screen.getByText(
        /^These options are managed by the .Family Pedigree.+ stage/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Create new option' }),
    ).not.toBeInTheDocument();
  });

  it('closes the row of an attribute that is deleted', async () => {
    const page = renderCodebook();
    const { user } = page;
    await user.click(
      screen.getByRole('button', { name: 'Edit attribute advice_friend' }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete attribute' }));
    await user.click(
      within(await question('Delete attribute')).getByRole('button', {
        name: 'Delete attribute',
      }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Edit attribute advice_friend' }),
      ).not.toBeInTheDocument(),
    );
    expect(queryNameField()).not.toBeInTheDocument();
    expect(
      attributeOf(page, personAttributeId('advice_friend')),
    ).toBeUndefined();
  });
});

describe('links to the page', () => {
  it('open the attribute that they name, past the filters that would hide it', async () => {
    const view = createCodebookView();
    const first = renderCodebook({ view });
    await first.user.type(search(), 'zzz');
    first.unmount();
    const onLinkClosed = vi.fn();

    renderCodebook({
      view,
      link: {
        entity: 'node',
        type: PERSON,
        attribute: personAttributeId('contactFreq'),
      },
      onLinkClosed,
    });

    expect(await screen.findByDisplayValue('contactFreq')).toBeInTheDocument();
    expect(search()).toHaveValue('');
    expect(onLinkClosed).toHaveBeenCalledTimes(1);
  });

  it('ask before they replace an attribute with unsaved changes', async () => {
    const page = renderCodebook();
    await page.user.click(
      screen.getByRole('button', { name: 'Edit attribute contactFreq' }),
    );
    await page.user.type(nameField(), '_edited');
    page.rerender({
      link: {
        entity: 'node',
        type: PERSON,
        attribute: personAttributeId('contactType'),
      },
    });

    await page.user.click(
      within(await question('Discard your changes?')).getByRole('button', {
        name: 'Keep editing',
      }),
    );
    expect(nameField()).toHaveValue('contactFreq_edited');
  });

  it('move to a dynamic attribute, and open its editor', async () => {
    const view = createCodebookView();
    const first = renderCodebook({ view });
    await first.user.type(search(), 'zzz');
    first.unmount();

    renderCodebook({
      view,
      prepare: withInterviewAttribute,
      link: { entity: 'interview', attribute: AGE_GROUP },
    });

    const dialog = await screen.findByRole('dialog', {
      name: 'Dynamic attribute for the interview',
    });
    expect(within(dialog).getByRole('textbox', { name: /^Name/ })).toHaveValue(
      'Age group',
    );
    // The page behind the dialog is inert.
    expect(screen.getByRole('searchbox', { hidden: true })).toHaveValue('');
  });

  it('move to the interview', async () => {
    const onLinkClosed = vi.fn();
    renderCodebook({ link: { entity: 'interview' }, onLinkClosed });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Interview' })).toHaveFocus(),
    );
    expect(onLinkClosed).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('move to the participant', async () => {
    const onLinkClosed = vi.fn();
    renderCodebook({ link: { entity: 'ego' }, onLinkClosed });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ego' })).toHaveFocus(),
    );
    expect(onLinkClosed).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

it('gives the focus to the heading of the shown page after the open type is deleted', async () => {
  // A router can keep the page that was left in the document, hidden.
  const left = document.createElement('h1');
  Object.assign(left, { tabIndex: -1, checkVisibility: () => false });
  left.setAttribute('data-route-focus-target', '');
  document.body.prepend(left);
  onTestFinished(() => left.remove());
  const page = renderCodebook({
    prepare: (protocol) => {
      protocol.codebook = {
        node: {
          [SPARE_TYPE]: {
            name: 'spare',
            label: { en: 'Spare' },
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
            variables: {},
          },
        },
      };
      protocol.stages = [];
    },
  });

  await page.user.click(
    screen.getByRole('button', { name: 'Delete type spare' }),
  );
  await page.user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: /^Delete/,
    }),
  );

  await waitFor(() =>
    expect(
      screen.getByRole('heading', { level: 1, name: 'Codebook' }),
    ).toHaveFocus(),
  );
});

it('moves to its own section when a page that was left shows the same types', async () => {
  const left = renderCodebook();
  const leftSection = screen.getByRole('button', { name: 'Ego' });
  renderCodebook({ link: { entity: 'ego' } });

  await waitFor(() =>
    expect(document.activeElement).toHaveAccessibleName('Ego'),
  );
  expect(leftSection).not.toHaveFocus();
  left.unmount();
});

describe('in a host with a sidebar of its own', () => {
  it('has a bar in place of the sidebar, with a menu that moves to a section', async () => {
    const { user } = renderCodebook({ layout: 'toolbar' });

    expect(
      screen.queryByRole('navigation', { name: 'Codebook sections' }),
    ).not.toBeInTheDocument();

    const go = screen.getByRole('button', { name: 'Go to section' });
    await user.click(go);
    await screen.findByRole('menuitem', { name: /^person/ });
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    expect(go).toHaveFocus();

    await user.click(go);
    await user.click(await screen.findByRole('menuitem', { name: /^person/ }));
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    expect(
      within(sectionNamed('person')).getByRole('button', { name: 'person' }),
    ).toHaveFocus();
  });

  it('lists only the sections that match the filters', async () => {
    const { user } = renderCodebook({ layout: 'toolbar' });
    const go = screen.getByRole('button', { name: 'Go to section' });

    await user.type(search(), 'layout');
    await user.click(go);
    expect(
      screen.queryByRole('menuitem', { name: /^person/ }),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.clear(search());
    await user.type(search(), 'matches nothing at all');
    expect(go).toBeDisabled();
  });

  it('creates a node type or an edge type from one menu', async () => {
    const { user } = renderCodebook({ layout: 'toolbar' });
    const create = screen.getByRole('button', { name: 'Create type' });

    await user.click(create);
    expect(
      await screen.findByRole('menuitem', { name: 'Create edge type' }),
    ).toBeVisible();
    await user.click(
      screen.getByRole('menuitem', { name: 'Create node type' }),
    );
    expect(await screen.findByRole('dialog')).toHaveAccessibleName(
      /node type/i,
    );
  });

  it('says why no type can be created while the protocol is read-only', () => {
    renderCodebook({ layout: 'toolbar', readOnly: true });
    const create = screen.getByRole('button', { name: 'Create type' });

    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(create).toHaveAccessibleDescription(/Ada is editing/);
    fireEvent.click(create);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
