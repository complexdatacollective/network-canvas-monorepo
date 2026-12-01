import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  dynamicValueNameFor,
  type LocaleTag,
  optionCaseKey,
} from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../../../localization/localizedText.ts';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { testId, testVariableId } from '../../../testing/testId.ts';
import { DynamicMessageEditor } from '../DynamicMessageEditor.tsx';
import type { DynamicMessageSite } from '../messageSite.ts';

const ENGLISH: ProtocolLocalization = { defaultLocale: 'en', locales: ['en'] };
const LOCALE: LocaleTag = 'en';

const MOOD_ID = testVariableId('mood');
const MOOD = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: MOOD_ID,
});
const HAPPY = testId('option/happy');
const HAPPY_KEY = optionCaseKey(HAPPY);
const MOOD_VARIABLE = {
  name: 'mood',
  type: 'categorical' as const,
  options: [{ id: HAPPY, value: 'happy', label: { en: 'Happy' } }],
};

const AGE_ID = testVariableId('age');
const AGE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: AGE_ID,
});
const AGE_VARIABLE = { name: 'age', type: 'number' as const };

const EGO_VARIABLES = { [MOOD_ID]: MOOD_VARIABLE, [AGE_ID]: AGE_VARIABLE };

/** A dynamic attribute that the codebook defines for the participant. */
const NICKNAME_ID = testId('dynamic/nickname');
const NICKNAME = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'ego',
  id: NICKNAME_ID,
});
const EGO_DYNAMIC_ATTRIBUTES = { [NICKNAME_ID]: { name: 'Nickname' } };

type Held = {
  message: string;
  conditions: Readonly<Record<string, unknown>>;
};

type HostOptions = Readonly<{
  message: string;
  multiLine?: boolean;
  localization?: ProtocolLocalization;
  /** The language being edited. */
  locale?: LocaleTag;
  /** Whether the participant's codebook entry has dynamic attributes. */
  egoDynamicAttributes?: boolean;
}>;

/**
 * One text, and the conditions of its stage, held as a stage form holds
 * them. The participant's mood and age are the attributes it can show; no
 * rules can be written here, so the first logic offered is a version for
 * each answer.
 */
const renderHost = ({
  message,
  multiLine = false,
  localization = ENGLISH,
  locale = LOCALE,
  egoDynamicAttributes = false,
}: HostOptions) => {
  const held: { current: Held } = {
    current: { message, conditions: {} },
  };
  const onMessageChange = vi.fn();
  function Host() {
    const [text, setText] = useState(message);
    const [conditions, setConditions] = useState<
      Readonly<Record<string, unknown>>
    >({});
    useLayoutEffect(() => {
      held.current = { message: text, conditions };
    });
    const site: DynamicMessageSite = {
      context: {
        roles: new Set(['ego']),
        variablesFor: (role) => (role === 'ego' ? EGO_VARIABLES : undefined),
        ...(egoDynamicAttributes && {
          dynamicAttributesFor: (role) =>
            role === 'ego' ? EGO_DYNAMIC_ATTRIBUTES : undefined,
        }),
      },
      conditions: {
        values: conditions,
        set: setConditions,
        codebook: { ego: { variables: EGO_VARIABLES } },
        subject: undefined,
        allowEgoRules: false,
      },
    };
    return (
      <DynamicMessageEditor
        id="text"
        name="text"
        ariaDescribedBy=""
        readOnly={false}
        markdown={multiLine}
        singleLine={!multiLine}
        message={text}
        onMessageChange={(next) => {
          onMessageChange(next);
          setText(next ?? '');
        }}
        locale={locale}
        site={site}
      />
    );
  }
  const { unmount } = render(
    <ProtocolLocalizationProvider localization={localization}>
      <DialogProvider>
        <Host />
      </DialogProvider>
    </ProtocolLocalizationProvider>,
  );
  return { held, onMessageChange, unmount, user: userEvent.setup() };
};

/**
 * Clicks a value's pill. The editor finds what was clicked through
 * `elementFromPoint`, which jsdom does not implement, so the pill is what is
 * at every point while it is clicked.
 */
const clickPill = async (
  user: ReturnType<typeof userEvent.setup>,
  pill: HTMLElement,
) => {
  const original = document.elementFromPoint.bind(document);
  const target = pill.querySelector('data') ?? pill;
  document.elementFromPoint = () => target;
  try {
    await user.click(target);
  } finally {
    document.elementFromPoint = original;
  }
};

/** The pill drawn for the value `name` in the text. */
const pillIn = (editor: HTMLElement, name: string) =>
  editor.querySelector<HTMLElement>(`[data-inline-value="${name}"]`);

describe('the values of a text', () => {
  it('keeps a value this place can no longer offer, saying that it was deleted', async () => {
    const gone = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: testVariableId('deleted'),
    });
    const { onMessageChange } = renderHost({
      message: `Hello {${gone}}, welcome`,
    });
    const editor = await screen.findByRole('textbox');
    await waitFor(() =>
      expect(
        pillIn(editor, gone)?.querySelector('data[value="Deleted attribute"]'),
      ).toBeInTheDocument(),
    );
    expect(pillIn(editor, gone)?.querySelector('data')).toHaveAttribute(
      'data-attribute-missing',
    );
    expect(onMessageChange).not.toHaveBeenCalled();
  });

  it('reads a value named in the interface’s words in the interface’s language, and an attribute’s name in its own', async () => {
    renderHost({ message: `On {now}, {${MOOD}}` });
    const editor = await screen.findByRole('textbox');
    const nameOf = (value: string) =>
      pillIn(editor, value)?.querySelector('data [dir]') ?? null;
    await waitFor(() =>
      expect(nameOf('now')).toHaveTextContent('Today’s date'),
    );
    expect(nameOf('now')).toHaveAttribute('lang', 'en');
    expect(nameOf(MOOD)).toHaveTextContent('mood');
    expect(nameOf(MOOD)).not.toHaveAttribute('lang');
    expect(nameOf(MOOD)).toHaveAttribute('dir', 'auto');
  });

  it('opens nothing when the pill of a dynamic attribute of the codebook is clicked', async () => {
    const { user, onMessageChange } = renderHost({
      message: `Hello {${NICKNAME}}`,
      egoDynamicAttributes: true,
    });
    const editor = await screen.findByRole('textbox');
    const pill = await waitFor(() => {
      const found = pillIn(editor, NICKNAME);
      expect(found).toHaveTextContent('Nickname');
      return found;
    });
    if (pill === null) throw new Error('No pill for the dynamic attribute');
    await clickPill(user, pill);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onMessageChange).not.toHaveBeenCalled();
  });

  it('shows text that it cannot open as it is stored, rather than failing', async () => {
    renderHost({ message: `Hi{${MOOD}, select, missing {} other { there}}` });
    expect(
      await screen.findByText(/This wording cannot be edited here/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('the Attribute menu', () => {
  it('lists what the text can show under the heading of whose it is, and puts the chosen one in', async () => {
    const { user, held } = renderHost({ message: 'Hello ' });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.click(screen.getByRole('button', { name: 'Attribute' }));

    const menu = await screen.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    expect(within(menu).getByText('Ego attributes')).toBeInTheDocument();
    // The stage has no dynamic attributes of its own to offer.
    expect(within(menu).queryByText('Dynamic attributes')).toBeNull();
    expect(within(menu).getByText('Interview attributes')).toBeInTheDocument();

    await user.click(within(menu).getByRole('option', { name: /^mood/ }));
    await waitFor(() => expect(held.current.message).toContain(`{${MOOD}}`));
  });
});

const ANSWERS_BLOCK = [
  'Before',
  '',
  `{${MOOD}, select, missing {} ${HAPPY_KEY} {Glad to hear it.} other {Thanks.}}`,
  '',
  'After',
].join('\n');

describe('a logic block', () => {
  it('labels each branch with the case in which it is shown', async () => {
    renderHost({ message: ANSWERS_BLOCK, multiLine: true });
    const editor = await screen.findByRole('textbox');
    await waitFor(() =>
      expect(editor.querySelectorAll('[data-logic-branch-view]')).toHaveLength(
        3,
      ),
    );
    const labels = [...editor.querySelectorAll('[data-logic-branch-view]')].map(
      (branch) => branch.getAttribute('data-key'),
    );
    expect(labels).toEqual(['missing', HAPPY_KEY, 'otherwise']);
    expect(editor).toHaveTextContent('If not known');
    expect(editor).toHaveTextContent('Any other answer');
    expect(editor).toHaveTextContent('Glad to hear it.');
  });

  it('asks before a change to its settings deletes a branch with content, and can be deleted', async () => {
    const { user, held } = renderHost({
      message: ANSWERS_BLOCK,
      multiLine: true,
    });
    await screen.findByRole('textbox');
    await user.click(
      await screen.findByRole('button', { name: 'Logic block settings' }),
    );
    const popover = await screen.findByRole('dialog', {
      name: 'Logic block settings',
    });
    await user.click(within(popover).getByRole('checkbox', { name: 'Happy' }));

    const confirm = await screen.findByRole('dialog', {
      name: 'Delete content?',
    });
    await user.click(
      within(confirm).getByRole('button', { name: 'Delete content' }),
    );
    await waitFor(() =>
      expect(held.current.message).not.toContain('Glad to hear it.'),
    );
    expect(held.current.message).toContain('Thanks.');
    // The settings stay open behind the question, and after it.
    expect(
      screen.getByRole('dialog', { name: 'Logic block settings' }),
    ).toBeInTheDocument();
    expect(
      within(popover).getByRole('checkbox', { name: 'Happy' }),
    ).not.toBeChecked();

    // Deleting the block is the last of its settings, as every block's is.
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Logic block settings' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('button', { name: 'Delete logic block' }),
    ).toBeNull();
    await user.click(
      screen.getByRole('button', { name: 'Logic block settings' }),
    );
    // It still contains content, so deleting it asks first.
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Logic block settings' }),
      ).getByRole('button', { name: 'Delete logic block' }),
    );
    const cancelled = await screen.findByRole('dialog', {
      name: 'Delete logic block?',
    });
    await user.click(within(cancelled).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Delete logic block?' }),
      ).not.toBeInTheDocument(),
    );
    expect(held.current.message).toContain(MOOD);

    await user.click(
      screen.getByRole('button', { name: 'Delete logic block' }),
    );
    const confirmDelete = await screen.findByRole('dialog', {
      name: 'Delete logic block?',
    });
    await user.click(
      within(confirmDelete).getByRole('button', { name: 'Delete logic block' }),
    );
    await waitFor(() => expect(held.current.message).not.toContain(MOOD));
    expect(held.current.message).toContain('Before');
    expect(held.current.message).toContain('After');
  });

  it('is deleted without a question when none of its versions contains anything', async () => {
    const { user, held } = renderHost({
      message: [
        'Before',
        '',
        `{${MOOD}, select, missing {} ${HAPPY_KEY} {} other {}}`,
        '',
        'After',
      ].join('\n'),
      multiLine: true,
    });
    await screen.findByRole('textbox');
    await user.click(
      await screen.findByRole('button', { name: 'Logic block settings' }),
    );
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Logic block settings' }),
      ).getByRole('button', { name: 'Delete logic block' }),
    );
    await waitFor(() => expect(held.current.message).not.toContain(MOOD));
    expect(
      screen.queryByRole('dialog', { name: 'Delete logic block?' }),
    ).not.toBeInTheDocument();
  });

  it('is put in from the toolbar with its settings open', async () => {
    const { user, held } = renderHost({ message: 'Intro', multiLine: true });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.click(screen.getByRole('button', { name: 'Logic block' }));

    expect(
      await screen.findByRole('dialog', { name: 'Logic block settings' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(held.current.message).toContain(`{${MOOD}, select,`),
    );
    expect(held.current.message).toContain('Intro');
  });
});

describe('a logic block for singular or plural numbers', () => {
  const ENGLISH_AND_ARABIC: ProtocolLocalization = {
    defaultLocale: 'en',
    locales: ['en', 'ar'],
  };
  // Written in English, with English's number forms, and pasted into the
  // Arabic text.
  const ENGLISH_BLOCK = [
    'Before',
    '',
    `{${AGE}, select, missing {} other {{${AGE}, plural, one {One year} other {Many years}}}}`,
  ].join('\n');

  it('offers the number forms of the language being edited that it has no version for, and keeps its content', async () => {
    const { user, held } = renderHost({
      message: ENGLISH_BLOCK,
      multiLine: true,
      localization: ENGLISH_AND_ARABIC,
      locale: 'ar',
    });
    const editor = await screen.findByRole('textbox');
    const add = await screen.findByRole('button', {
      name: /^Add a version for each number form of /,
    });
    await user.click(add);

    await waitFor(() =>
      expect(
        [...editor.querySelectorAll('[data-logic-branch-view]')].map((branch) =>
          branch.getAttribute('data-key'),
        ),
      ).toEqual(['missing', 'zero', 'one', 'two', 'few', 'many', 'other']),
    );
    expect(held.current.message).toContain('One year');
    expect(held.current.message).toContain('Many years');
    expect(
      screen.queryByRole('button', {
        name: /^Add a version for each number form of /,
      }),
    ).not.toBeInTheDocument();
  });

  it('offers nothing when it has a version for each number form', async () => {
    renderHost({ message: ENGLISH_BLOCK, multiLine: true });
    await screen.findByRole('textbox');
    await waitFor(() =>
      expect(
        document.querySelectorAll('[data-logic-branch-view]'),
      ).toHaveLength(3),
    );
    expect(
      screen.queryByRole('button', {
        name: /^Add a version for each number form of /,
      }),
    ).not.toBeInTheDocument();
  });
});

describe('the toolbar group of the insert tools', () => {
  it('is named by what it contains: an attribute, and a logic block in text with several lines', async () => {
    const { unmount } = renderHost({ message: 'Hello' });
    expect(
      await screen.findByRole('group', { name: 'Insert an attribute' }),
    ).toContainElement(screen.getByRole('button', { name: 'Attribute' }));
    unmount();

    renderHost({ message: 'Intro', multiLine: true });
    const group = await screen.findByRole('group', {
      name: 'Insert an attribute or logic block',
    });
    expect(group).toContainElement(
      screen.getByRole('button', { name: 'Logic block' }),
    );
  });
});

describe('undo', () => {
  it('takes back a value put in from the Attribute menu', async () => {
    const { user, held } = renderHost({ message: 'Hello' });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.click(screen.getByRole('button', { name: 'Attribute' }));
    await user.click(await screen.findByRole('option', { name: /^mood/ }));
    await waitFor(() => expect(held.current.message).toContain(MOOD));

    await user.click(editor);
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(held.current.message).not.toContain(MOOD));
  });
});

describe('a line that the stored text cannot contain', () => {
  it('stays in the text when the editor loses focus', async () => {
    const { user, onMessageChange } = renderHost({
      message: 'Hello',
      multiLine: true,
    });
    const editor = await screen.findByRole('textbox');
    await user.click(editor);
    await user.type(editor, ' there');
    await waitFor(() =>
      expect(onMessageChange).toHaveBeenLastCalledWith('Hello there'),
    );

    // An empty paragraph after the last one writes nothing new.
    await user.keyboard('{Enter}');
    expect(editor.querySelectorAll('p')).toHaveLength(2);
    const writes = onMessageChange.mock.calls.length;

    await user.click(document.body);
    await waitFor(() => expect(editor).not.toHaveFocus());
    expect(editor.querySelectorAll('p')).toHaveLength(2);
    expect(onMessageChange).toHaveBeenCalledTimes(writes);
  });
});
