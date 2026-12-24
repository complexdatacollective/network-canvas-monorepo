import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Editor, type TiptapEditorHTMLElement } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { JSONContent } from '@tiptap/react';
import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { inlineValuesFor } from '../../../testing/inlineValues';
import { withMod } from '../../../testing/modKey';
import { withSafeTypingIntoRichText } from '../../../testing/withSafeTypingIntoRichText';
import type { RichTextCommands } from '../richText/insertTools';
import {
  INLINE_LOGIC_VERSION_LENGTH,
  inlineLogicVersionPreview,
  shownVersions,
} from '../richText/versionsPill';
import RichTextEditorField, {
  type RichTextVersionsActivate,
  type RichTextVersionsHandle,
  RichTextVersionField,
} from '../RichTextEditor';
import {
  branch,
  doc,
  field as fieldBlock,
  logic as logicBlock,
  paragraph,
  press,
  renderSections,
  text,
  value,
} from './sectionEditor';
import { chooseInsertItem } from './toolbarMenus';

const hasEditor = (element: HTMLElement): element is TiptapEditorHTMLElement =>
  'editor' in element && element.editor instanceof Editor;

const editorOf = (element: HTMLElement): Editor => {
  if (!hasEditor(element) || element.editor === undefined) {
    throw new Error('not a rich text editor');
  }
  return element.editor;
};

const META = { logic: 'condition', condition: 'c1' };

/** Inline logic as the value holds it: "Are you / Is {name} / Is this person". */
const logic = (
  versions: readonly Readonly<{
    key: string;
    content: JSONContent[];
  }>[] = [
    { key: 'participant', content: [text('Are you')] },
    { key: 'named', content: [text('Is '), value('name')] },
    { key: 'other', content: [text('Is this person')] },
  ],
): JSONContent => ({
  type: 'versions',
  attrs: {
    label: 'Logic',
    meta: META,
    versions: versions.map(({ key, content }) => ({
      key,
      label: key,
      content,
    })),
  },
});

const LIVING = doc(paragraph(logic(), text(' living or deceased?')));

/** The `versions` element the field reports, wherever it is in the line. */
const versionsIn = (reported: JSONContent | undefined) =>
  reported?.content?.[0]?.content?.find((node) => node.type === 'versions');

type Opened = Readonly<{
  meta: unknown;
  element: HTMLElement;
  position: number;
  handle: RichTextVersionsHandle;
}>;

/**
 * A single-line field holding inline logic, whose settings show a Show field
 * for each version (with a one-value Attribute tool), as a consumer's
 * popover does.
 */
function Host({
  initial,
  onChange,
  onActivate,
  commandsRef,
  changeMode = 'input',
}: {
  initial: JSONContent;
  onChange: (value: JSONContent | undefined) => void;
  onActivate?: (opened: Opened) => void;
  commandsRef?: React.Ref<RichTextCommands>;
  changeMode?: 'input' | 'blur';
}) {
  const [current, setCurrent] = useState<JSONContent | undefined>(initial);
  const [opened, setOpened] = useState<Opened | null>(null);
  const activate: RichTextVersionsActivate = (
    meta,
    element,
    position,
    handle,
  ) => {
    const next = { meta, element, position, handle };
    onActivate?.(next);
    setOpened(next);
  };
  const attributes = opened?.handle.attributes();
  return (
    <>
      <RichTextEditorField
        id="question"
        name="question"
        aria-label="Question"
        singleLine
        changeMode={changeMode}
        inlineValues={inlineValuesFor({ name: 'Name' })}
        versions={{ onActivate: activate }}
        commandsRef={commandsRef}
        value={current}
        onChange={(next) => {
          setCurrent(next);
          onChange(next);
        }}
      />
      {opened !== null && (
        <section aria-label="Settings">
          {attributes?.versions.map((version) => (
            <RichTextVersionField
              key={version.key}
              versions={opened.handle}
              versionKey={version.key}
              aria-label={`Show for ${version.key}`}
              placeholder="Nothing is shown"
              insertTools={{
                items: ({ commands }) => [
                  {
                    key: 'attribute',
                    group: 'content',
                    place: 'sentence',
                    icon: null,
                    label: 'Attribute',
                    description: 'Show the value of an attribute.',
                    disabled: false,
                    onSelect: () => commands.insertInlineValue('name'),
                  },
                ],
              }}
            />
          ))}
          <button type="button" onClick={() => opened.handle.remove()}>
            Delete logic
          </button>
          {/* As a consumer takes back logic just put in: what it wrapped
              goes back in its place. */}
          <button
            type="button"
            onClick={() =>
              opened.handle.takeBack(
                opened.handle.attributes()?.versions[0]?.content ?? [],
              )
            }
          >
            Take back logic
          </button>
          <button
            type="button"
            onClick={() =>
              opened.handle.update({
                // Named without their content, which is kept by key.
                versions: [
                  ...(opened.handle.attributes()?.versions ?? []).map(
                    ({ key, label }) => ({ key, label }),
                  ),
                  { key: 'extra', label: 'extra' },
                ],
              })
            }
          >
            Add else if
          </button>
        </section>
      )}
    </>
  );
}

const renderHost = (
  initial: JSONContent = LIVING,
  props: Partial<Parameters<typeof Host>[0]> = {},
) => {
  const onChange = vi.fn<(value: JSONContent | undefined) => void>();
  const onActivate = vi.fn<(opened: Opened) => void>();
  const commandsRef = createRef<RichTextCommands>();
  const user = withSafeTypingIntoRichText(userEvent.setup());
  render(
    <>
      <Host
        initial={initial}
        onChange={onChange}
        onActivate={onActivate}
        commandsRef={commandsRef}
        {...props}
      />
      <button type="button">Elsewhere</button>
    </>,
  );
  const textbox = () => screen.findByRole('textbox', { name: 'Question' });
  return {
    user,
    onChange,
    onActivate,
    textbox,
    editor: async () => editorOf(await textbox()),
    commands: () => {
      if (commandsRef.current === null) throw new Error('no commands');
      return commandsRef.current;
    },
    pill: () =>
      screen.findByRole('button', {
        name: 'Logic: Are you / Is Name / Is this person',
      }),
  };
};

describe('shownVersions', () => {
  const shown = (...words: string[]) => shownVersions(words, (word) => word);

  it('gives each wording once, in order', () => {
    expect(shown('friend', 'friends', 'friend')).toEqual(['friend', 'friends']);
  });

  it('gives all the versions that show nothing as one, where the first of them is', () => {
    expect(shown('friend', '', 'friends', '')).toEqual([
      'friend',
      '',
      'friends',
    ]);
  });

  it('does not take the word “nothing” for a version that shows nothing', () => {
    expect(shown('nothing', '')).toEqual(['nothing', '']);
  });

  it('gives none when every version shows nothing', () => {
    expect(shown('', '')).toEqual([]);
  });
});

describe('inline logic in a line of text (versions in settings mode)', () => {
  it('is a pill that shows its versions, separated by slashes, and names them to a screen reader', async () => {
    const view = renderHost();
    const pill = await view.pill();

    expect(pill).toHaveAttribute('aria-haspopup', 'dialog');
    expect(pill.textContent).toBe('Are you/Is Name/Is this person');
    expect(
      pill.querySelector('[data-inline-logic-value="name"]'),
    ).toHaveTextContent('Name');
    // It never opens in place: no version is written in the line.
    expect(screen.queryByRole('textbox', { name: 'participant' })).toBeNull();
    expect(pill).not.toHaveAttribute('aria-expanded');
  });

  it('tells whoever follows its handle of each change, with the same attributes until they change', async () => {
    const view = renderHost();
    await view.user.click(await view.pill());
    const handle = view.onActivate.mock.lastCall?.[0].handle;
    if (handle === undefined) throw new Error('the pill was not activated');
    const seen: unknown[] = [];
    // Read by the listener itself: nothing here is drawn again for it.
    const stop = handle.subscribe(() => seen.push(handle.attributes()?.meta));
    const before = handle.attributes();
    expect(handle.attributes()).toBe(before);

    act(() => handle.update({ meta: { logic: 'answers' } }));
    expect(seen.at(-1)).toEqual({ logic: 'answers' });
    expect(handle.attributes()).not.toBe(before);

    stop();
    const heard = seen.length;
    act(() => handle.update({ meta: META }));
    expect(seen).toHaveLength(heard);
  });

  it('says once that some versions show nothing, and cuts a long version short', async () => {
    const long = 'x'.repeat(INLINE_LOGIC_VERSION_LENGTH + 5);
    renderHost(
      doc(
        paragraph(
          logic([
            { key: 'a', content: [text('Yes')] },
            { key: 'b', content: [] },
            { key: 'c', content: [text(long)] },
            { key: 'd', content: [] },
          ]),
        ),
      ),
    );
    const pill = await screen.findByRole('button', {
      name: `Logic: Yes / nothing / ${long}`,
    });
    expect(pill.textContent).toBe(
      `Yes/nothing/${'x'.repeat(INLINE_LOGIC_VERSION_LENGTH)}…`,
    );
  });

  it('shows what the versions depend on while no version shows anything', async () => {
    renderHost(
      doc(
        paragraph(
          logic([
            { key: 'a', content: [] },
            { key: 'b', content: [] },
          ]),
        ),
      ),
    );
    const pill = await screen.findByRole('button', { name: 'Logic' });
    expect(pill.textContent).toBe('Logic');
  });

  it('asks the consumer to open its settings when the pill is clicked', async () => {
    const view = renderHost();
    await view.user.click(await view.pill());

    expect(view.onActivate).toHaveBeenCalledTimes(1);
    const [opened] = view.onActivate.mock.lastCall ?? [];
    expect(opened?.meta).toEqual(META);
    expect(opened?.position).toBe(1);
    expect(opened?.element).toBe(await view.pill());
    // Selected in its line, without the line taking focus from the settings.
    const editor = await view.editor();
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it('stays selected while its settings change it', async () => {
    const view = renderHost();
    await view.user.click(await view.pill());
    const [opened] = view.onActivate.mock.lastCall ?? [];
    const editor = await view.editor();
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);

    act(() => {
      opened?.handle.update({ label: 'Changed' });
    });

    expect(versionsIn(editor.getJSON())?.attrs?.label).toBe('Changed');
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(1);
  });

  it.each([['Enter'], [' ']])(
    'asks for its settings when %j is pressed while it is selected',
    async (key) => {
      const view = renderHost();
      const editor = await view.editor();
      act(() => {
        editor.commands.focus();
        editor.commands.setNodeSelection(1);
      });
      press(editor, key);
      await waitFor(() => expect(view.onActivate).toHaveBeenCalledTimes(1));
      // The key did not replace it.
      expect(versionsIn(editor.getJSON())).toBeDefined();
    },
  );

  it('is deleted whole by Backspace while it is selected', async () => {
    const view = renderHost();
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      editor.commands.setNodeSelection(1);
    });
    press(editor, 'Backspace');
    expect(versionsIn(editor.getJSON())).toBeUndefined();
    expect(editor.getText()).toBe(' living or deceased?');
  });

  it.each([
    ['ArrowLeft', 1],
    ['ArrowRight', 2],
  ])(
    'moves the caret off it with %s while it is selected, to that side',
    async (key, caret) => {
      const view = renderHost();
      const editor = await view.editor();
      act(() => {
        editor.commands.focus();
        editor.commands.setNodeSelection(1);
      });
      press(editor, key);
      expect(editor.state.selection).toBeInstanceOf(TextSelection);
      expect(editor.state.selection.from).toBe(caret);
      expect(view.onActivate).not.toHaveBeenCalled();
    },
  );
});

describe('the values and versions an inline logic pill shows', () => {
  const field = (
    labels: Readonly<Record<string, string>>,
    initial: JSONContent,
  ) => (
    <RichTextEditorField
      id="question"
      name="question"
      aria-label="Question"
      singleLine
      inlineValues={inlineValuesFor(labels)}
      versions={{ onActivate: () => undefined }}
      value={initial}
      onChange={() => undefined}
    />
  );

  it('draws its values with the values the field is given now, as the values in the line are', async () => {
    const line = doc(paragraph(value('name'), text(' '), logic()));
    // The first values cannot name the attribute yet (it is drawn as its id).
    const { rerender } = render(field({}, line));
    const textbox = await screen.findByRole('textbox', { name: 'Question' });
    const inLogic = () =>
      textbox.querySelector('[data-inline-logic-value="name"]');
    expect(inLogic()).toHaveTextContent('name');

    rerender(field({ name: 'Name' }, line));

    // The value in the line and the value in the pill both name it, at once.
    expect(
      textbox.querySelector('[data-inline-value="name"]'),
    ).toHaveTextContent('Name');
    expect(inLogic()).toHaveTextContent('Name');
  });

  it('draws a value in the pill at the size it is drawn at in the line', async () => {
    const view = renderHost();
    const frame = (await view.pill()).querySelector(
      '[data-inline-logic-value="name"]',
    );
    // No size of its own: the value keeps the size its pill is drawn at.
    expect(frame?.getAttribute('class')).not.toMatch(/text-/);
  });

  it('lists each wording once, keeping versions that differ in bold or italic', async () => {
    renderHost(
      doc(
        paragraph(
          logic([
            { key: 'a', content: [text('happy '), value('name')] },
            { key: 'b', content: [text('well')] },
            { key: 'c', content: [text('happy '), value('name')] },
            { key: 'd', content: [text('well ')] },
            {
              key: 'e',
              content: [{ ...text('well'), marks: [{ type: 'bold' }] }],
            },
          ]),
        ),
      ),
    );
    // A screen reader hears each wording once.
    const pill = await screen.findByRole('button', {
      name: 'Logic: happy Name / well',
    });
    expect(pill.textContent).toBe('happy Name/well/well');
    expect(pill.querySelectorAll('strong')).toHaveLength(1);
    expect(pill.querySelectorAll('[data-inline-logic-version]')).toHaveLength(
      3,
    );
  });

  it('keeps each value, and the logic mark, on a line with the words beside it, and lets the other words wrap', async () => {
    renderHost(
      doc(
        paragraph(
          logic([
            {
              key: 'a',
              content: [
                text('Back to the study, '),
                value('name'),
                text(' and welcome'),
              ],
            },
            { key: 'b', content: [text('Welcome to the study')] },
          ]),
        ),
      ),
    );
    const pill = await screen.findByRole('button', {
      name: /^Logic: Back to the study/,
    });
    // Nothing in the pill is kept from wrapping as a whole version.
    expect(
      pill.querySelector('[data-inline-logic-version].whitespace-nowrap'),
    ).toBeNull();
    const runs = Array.from(
      pill.querySelectorAll('[data-inline-logic-together]'),
    );
    // The mark with the first word, and the value with the words beside it,
    // each as one box that moves to the next line whole.
    // The slash after the first version is kept with its last word, so it
    // never starts a line of its own.
    expect(runs.map((run) => run.textContent)).toEqual([
      'Back',
      'study, Name and',
      'welcome/',
    ]);
    expect(
      runs[2]?.querySelector('[data-inline-logic-separator]'),
    ).not.toBeNull();
    for (const run of runs) expect(run).toHaveClass('inline-block');
    expect(runs[0]?.querySelector('svg')).not.toBeNull();
    expect(
      runs[1]?.querySelector('[data-inline-logic-value="name"]'),
    ).not.toBeNull();
  });
});

describe('the Show fields of inline logic', () => {
  const open = async (view: ReturnType<typeof renderHost>) => {
    await view.user.click(await view.pill());
    return within(await screen.findByRole('region', { name: 'Settings' }));
  };

  it('are single-line editors with Bold, Italic and Insert', async () => {
    const view = renderHost();
    const settings = await open(view);
    const show = settings.getByRole('textbox', { name: 'Show for named' });

    expect(show).toHaveAttribute('aria-multiline', 'false');
    expect(show).toHaveTextContent('Is Name');
    const field = show.closest('[data-version-field]');
    if (!(field instanceof HTMLElement)) throw new Error('no Show field');
    const toolbar = within(within(field).getByRole('toolbar'));
    expect(toolbar.getByRole('button', { name: 'Bold' })).toBeVisible();
    expect(toolbar.getByRole('button', { name: 'Italic' })).toBeVisible();
    expect(toolbar.getByRole('button', { name: 'Insert' })).toBeVisible();
    // Nothing a single line cannot hold.
    expect(toolbar.queryByRole('button', { name: 'List' })).toBeNull();
    expect(toolbar.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Its name is the interface's words, a translated message, so it says the
  // interface's language over the text's (see
  // `RichTextEditorInterfaceLanguage.test.tsx` for the field's own toolbar).
  it('name their Insert button in the interface’s language', async () => {
    const view = renderHost();
    const settings = await open(view);
    const show = settings.getByRole('textbox', { name: 'Show for named' });
    const field = show.closest('[data-version-field]');
    if (!(field instanceof HTMLElement)) throw new Error('no Show field');

    const button = within(field).getByRole('button', { name: 'Insert' });
    expect(button).toHaveAttribute('lang', 'en');
    expect(button).toHaveAttribute('dir', 'ltr');
  });

  it('open the emoji menu from their Insert menu, keep it open, and put the emoji picked into the version', async () => {
    const view = renderHost();
    const settings = await open(view);
    const show = settings.getByRole('textbox', { name: 'Show for other' });
    const field = show.closest('[data-version-field]');
    if (!(field instanceof HTMLElement)) throw new Error('no Show field');

    await view.user.click(show);
    await chooseInsertItem(view.user, /^Emoji/, field);
    const search = await screen.findByRole('combobox', { name: 'Search' });
    // The menu keeps the keyboard: opening it does not hand the caret back
    // to the Show field, which would close it at once.
    await waitFor(() => expect(search).toHaveFocus());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(search).toBeInTheDocument();
    expect(search).toHaveFocus();

    await view.user.type(search, 'hospital');
    await view.user.click(await screen.findByRole('option', { name: /🏥/ }));

    await waitFor(() =>
      expect(
        versionsIn(view.onChange.mock.lastCall?.[0])?.attrs?.versions[2]
          ?.content?.[0]?.text,
      ).toContain('🏥'),
    );
    // Picked, the emoji hands the caret back to the version it went into.
    await waitFor(() => expect(show).toHaveFocus());
  });

  it('write each version into the element in the field’s text', async () => {
    const view = renderHost();
    const settings = await open(view);
    const show = settings.getByRole('textbox', { name: 'Show for other' });

    // A click puts the caret at the start of the line.
    await view.user.type(show, 'Now: ');

    await waitFor(() =>
      expect(
        versionsIn(view.onChange.mock.lastCall?.[0])?.attrs?.versions[2],
      ).toEqual({
        key: 'other',
        label: 'other',
        content: [text('Now: Is this person')],
      }),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Logic: Are you / Is Name / Now: Is this person',
      }),
    ).toBeInTheDocument();
  });

  it('put in the consumer’s values at the caret', async () => {
    const view = renderHost();
    const settings = await open(view);
    const show = settings.getByRole('textbox', {
      name: 'Show for participant',
    });
    await view.user.click(show);
    const field = show.closest('[data-version-field]');
    if (!(field instanceof HTMLElement)) throw new Error('no Show field');
    await chooseInsertItem(view.user, /^Attribute/, field);

    await waitFor(() =>
      expect(show.querySelector('[data-inline-value="name"]')).not.toBeNull(),
    );
  });

  it('share the field’s history: an edit in one is undone from it, and redone from the field', async () => {
    const view = renderHost();
    const settings = await open(view);
    const show = settings.getByRole('textbox', { name: 'Show for other' });
    await view.user.type(show, '!');
    await waitFor(() => expect(show).toHaveTextContent('!Is this person'));

    await view.user.keyboard(withMod('z'));
    await waitFor(() => expect(show).toHaveTextContent(/^Is this person$/));

    const editor = await view.editor();
    act(() => {
      editor.commands.redo();
    });
    await waitFor(() => expect(show).toHaveTextContent('!Is this person'));
    expect(
      versionsIn(view.onChange.mock.lastCall?.[0])?.attrs?.versions[2]?.content,
    ).toEqual([text('!Is this person')]);
  });

  it('show the consumer’s placeholder while a version is empty', async () => {
    const view = renderHost(
      doc(paragraph(logic([{ key: 'empty', content: [] }]))),
    );
    await view.user.click(await screen.findByRole('button', { name: 'Logic' }));
    const show = await screen.findByRole('textbox', { name: 'Show for empty' });
    expect(show.querySelector('p')).toHaveAttribute(
      'data-placeholder',
      'Nothing is shown',
    );
  });

  it('report their edits on leaving them, in a field that reports on blur', async () => {
    const view = renderHost(LIVING, { changeMode: 'blur' });
    const settings = await open(view);
    const show = settings.getByRole('textbox', { name: 'Show for other' });
    await view.user.type(show, '¿');
    await view.user.click(screen.getByRole('button', { name: 'Elsewhere' }));

    await waitFor(() =>
      expect(
        versionsIn(view.onChange.mock.lastCall?.[0])?.attrs?.versions[2]
          ?.content,
      ).toEqual([text('¿Is this person')]),
    );
  });
});

describe('a version holding a mark that its field does not offer', () => {
  // A single-line field offers no links, so a Show field's editor has no
  // `link` mark. A version that contains one anyway (loaded from a message,
  // or pasted from a multi-line field) must still show its words: an editor
  // that cannot read a mark starts empty, and the next edit saves the blank.
  const linked = doc(
    paragraph(
      logic([
        {
          key: 'other',
          content: [
            text('Read '),
            {
              type: 'text',
              marks: [
                { type: 'link', attrs: { href: 'https://example.com/' } },
              ],
              text: 'this site',
            },
          ],
        },
      ]),
    ),
  );

  it('shows the words of the version in its Show field, without the link', async () => {
    const view = renderHost(linked);
    await view.user.click(
      await screen.findByRole('button', { name: 'Logic: Read this site' }),
    );
    const show = await screen.findByRole('textbox', { name: 'Show for other' });
    await waitFor(() => expect(show.textContent).toBe('Read this site'));
    expect(show.querySelector('a')).toBe(null);
  });
});

describe('the handle the settings are given', () => {
  it('changes the versions as one undoable edit, keeping the content of each kept key', async () => {
    const view = renderHost();
    await view.user.click(await view.pill());
    await view.user.click(screen.getByRole('button', { name: 'Add else if' }));

    const added = versionsIn(view.onChange.mock.lastCall?.[0])?.attrs?.versions;
    expect(added).toHaveLength(4);
    expect(added[1]).toEqual({
      key: 'named',
      label: 'named',
      content: [text('Is '), value('name')],
    });
    expect(added[3]).toEqual({ key: 'extra', label: 'extra', content: [] });
    expect(
      await screen.findByRole('textbox', { name: 'Show for extra' }),
    ).toBeInTheDocument();

    const editor = await view.editor();
    act(() => {
      editor.commands.undo();
    });
    expect(versionsIn(editor.getJSON())?.attrs?.versions).toHaveLength(3);
  });

  it('deletes the element, and goes dead once it has gone', async () => {
    const view = renderHost();
    await view.user.click(await view.pill());
    const [opened] = view.onActivate.mock.lastCall ?? [];
    await view.user.click(screen.getByRole('button', { name: 'Delete logic' }));

    expect(versionsIn(view.onChange.mock.lastCall?.[0])).toBeUndefined();
    await waitFor(() => expect(opened?.handle.attributes()).toBeUndefined());
    expect(opened?.handle.position()).toBeUndefined();
    expect(
      screen.queryByRole('textbox', { name: 'Show for other' }),
    ).toBeNull();
  });
});

describe('insertVersions', () => {
  const VERSIONS = [
    { key: 'true', label: 'If' },
    { key: 'other', label: 'Otherwise' },
  ];

  it('wraps the whole line into the first version when nothing is selected, and opens its settings', async () => {
    const view = renderHost(doc(paragraph(text('Are you here?'))));
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      editor.commands.setTextSelection(3);
    });

    let element: HTMLElement | null = null;
    act(() => {
      element = view.commands().insertVersions({
        meta: META,
        label: 'Logic',
        versions: VERSIONS,
        wrapSelection: true,
      });
    });

    expect(element).not.toBeNull();
    expect(editor.getJSON()).toEqual(
      doc(
        paragraph({
          type: 'versions',
          attrs: {
            label: 'Logic',
            summary: null,
            meta: META,
            versions: [
              { key: 'true', label: 'If', content: [text('Are you here?')] },
              { key: 'other', label: 'Otherwise', content: [] },
            ],
          },
        }),
      ),
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    await waitFor(() => expect(view.onActivate).toHaveBeenCalledTimes(1));
    expect(view.onActivate.mock.lastCall?.[0].position).toBe(1);
  });

  it('is taken back by Undo, as if it had never been put in, and Redo can bring it back', async () => {
    const view = renderHost(doc(paragraph(text('Are you here?'))));
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      view.commands().insertVersions({
        meta: META,
        label: 'Logic',
        versions: VERSIONS,
        wrapSelection: true,
      });
    });
    const settings = await screen.findByRole('region', { name: 'Settings' });

    await view.user.click(
      within(settings).getByRole('button', { name: 'Take back logic' }),
    );

    expect(editor.getJSON()).toEqual(doc(paragraph(text('Are you here?'))));
    // Nothing for Undo to bring back.
    expect(editor.can().undo()).toBe(false);
    act(() => {
      editor.commands.redo();
    });
    expect(versionsIn(editor.getJSON())?.attrs?.versions[0].content).toEqual([
      text('Are you here?'),
    ]);
  });

  it('is taken back apart from the words typed just before it, which Undo then takes back', async () => {
    const view = renderHost(doc(paragraph(text('Are you here?'))));
    const editor = await view.editor();
    // Typed, and the logic put in around the line at once after it: one
    // step of the undo history, were the logic not put in as a step of its
    // own.
    act(() => {
      editor.commands.focus();
      editor.view.dispatch(editor.state.tr.insertText(' Yes', 14));
    });
    act(() => {
      view.commands().insertVersions({
        meta: META,
        label: 'Logic',
        versions: VERSIONS,
        wrapSelection: true,
      });
    });
    const settings = await screen.findByRole('region', { name: 'Settings' });

    await view.user.click(
      within(settings).getByRole('button', { name: 'Take back logic' }),
    );
    expect(editor.getJSON()).toEqual(doc(paragraph(text('Are you here? Yes'))));
    // Taken back by Undo, not removed as an ordinary change.
    expect(editor.can().redo()).toBe(true);

    act(() => {
      editor.commands.undo();
    });
    expect(editor.getJSON()).toEqual(doc(paragraph(text('Are you here?'))));
  });

  it('wraps only what is selected, marks and values included', async () => {
    const view = renderHost(
      doc(
        paragraph(
          text('Is '),
          value('name'),
          { type: 'text', text: ' alive', marks: [{ type: 'bold' }] },
          text('?'),
        ),
      ),
    );
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection({ from: 4, to: 11 });
    });
    act(() => {
      view.commands().insertVersions({
        meta: META,
        versions: VERSIONS,
        wrapSelection: true,
      });
    });

    const json: JSONContent = editor.getJSON();
    const line = json.content?.[0]?.content;
    expect(line?.[0]).toEqual(text('Is '));
    expect(line?.[1]?.attrs?.versions[0].content).toEqual([
      value('name'),
      { type: 'text', text: ' alive', marks: [{ type: 'bold' }] },
    ]);
    expect(line?.[2]).toEqual(text('?'));
  });

  it('puts in empty versions at the caret without wrapping', async () => {
    const view = renderHost(doc(paragraph(text('AB'))));
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(2);
    });
    act(() => {
      view.commands().insertVersions({ meta: META, versions: VERSIONS });
    });
    const json: JSONContent = editor.getJSON();
    const line = json.content?.[0]?.content;
    expect(line?.map((node) => node.type)).toEqual([
      'text',
      'versions',
      'text',
    ]);
    expect(line?.[1]?.attrs?.versions[0].content).toEqual([]);
  });

  it('is one undoable edit', async () => {
    const view = renderHost(doc(paragraph(text('Hello'))));
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(3);
      view.commands().insertVersions({
        meta: META,
        versions: VERSIONS,
        wrapSelection: true,
      });
    });
    expect(versionsIn(editor.getJSON())).toBeDefined();
    act(() => {
      editor.commands.undo();
    });
    expect(editor.getJSON()).toEqual(doc(paragraph(text('Hello'))));
  });

  it('wraps the whole line after Mod-a selects everything', async () => {
    const view = renderHost(doc(paragraph(text('Are you here?'))));
    await view.user.click(await view.textbox());
    await view.user.keyboard(withMod('a'));
    const editor = await view.editor();

    let element: HTMLElement | null = null;
    act(() => {
      element = view.commands().insertVersions({
        meta: META,
        versions: VERSIONS,
        wrapSelection: true,
      });
    });

    expect(element).not.toBeNull();
    const versions = versionsIn(editor.getJSON());
    expect(versions?.attrs?.versions[0].content).toEqual([
      text('Are you here?'),
    ]);
    const json: JSONContent = editor.getJSON();
    expect(json.content?.[0]?.content).toHaveLength(1);
  });

  it('keeps the content given for the first version when it wraps an empty line', async () => {
    const view = renderHost(doc(paragraph()));
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      view.commands().insertVersions({
        meta: META,
        versions: [
          { key: 'true', label: 'If', content: [text('Yes')] },
          { key: 'other', label: 'Otherwise' },
        ],
        wrapSelection: true,
      });
    });
    expect(versionsIn(editor.getJSON())?.attrs?.versions[0].content).toEqual([
      text('Yes'),
    ]);
  });

  it('replaces a selection only as far as the end of its first line', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Hello')), paragraph(text('World'))),
      versions: { onActivate: () => undefined },
    });
    const editor = await view.editor();
    act(() => {
      // From "He|llo" to "Wo|rld".
      editor.commands.setTextSelection({ from: 3, to: 10 });
      view.commands().insertVersions({ meta: META, versions: VERSIONS });
    });
    const json: JSONContent = editor.getJSON();
    const lines = json.content;
    expect(lines?.[0]?.content?.map((node) => node.type)).toEqual([
      'text',
      'versions',
    ]);
    expect(lines?.[0]?.content?.[0]).toEqual(text('He'));
    expect(lines?.[1]).toEqual(paragraph(text('World')));
  });

  it('wraps the first line of the text, not one inside a section, after Mod-a', async () => {
    const LOGIC_BLOCK = logicBlock(
      { condition: 'c2' },
      branch('true', paragraph(text('Shown'))),
    );
    const view = renderSections({
      value: doc(
        fieldBlock('f1', 'v1', 'Your name'),
        LOGIC_BLOCK,
        paragraph(text('Hello')),
        paragraph(text('World')),
      ),
      versions: { onActivate: () => undefined },
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      editor.commands.selectAll();
    });
    expect(view.insert().canInsertVersions).toBe(true);
    act(() => {
      view.commands().insertVersions({
        meta: META,
        versions: VERSIONS,
        wrapSelection: true,
      });
    });
    const json: JSONContent = editor.getJSON();
    const lines = json.content;
    expect(lines?.[0]).toEqual(fieldBlock('f1', 'v1', 'Your name'));
    expect(lines?.[1]).toEqual(LOGIC_BLOCK);
    expect(lines?.[2]?.content?.[0]?.attrs?.versions[0].content).toEqual([
      text('Hello'),
    ]);
    expect(lines?.[3]).toEqual(paragraph(text('World')));
  });

  it('goes into a field’s question and hint, each of which stays one line', async () => {
    const view = renderSections({
      value: doc(fieldBlock('f1', 'v1', 'Are you here?', 'Say yes or no')),
      versions: { onActivate: () => undefined },
    });
    const editor = await view.editor();
    const startOf = (part: 'fieldLabel' | 'fieldHint') => {
      let found = -1;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === part) found = position + 1;
      });
      return found;
    };
    for (const part of ['fieldLabel', 'fieldHint'] as const) {
      act(() => {
        editor.commands.focus();
        editor.commands.setTextSelection(startOf(part) + 2);
      });
      expect(view.insert().canInsertVersions).toBe(true);
      let element: HTMLElement | null = null;
      act(() => {
        element = view.commands().insertVersions({
          meta: META,
          versions: VERSIONS,
          wrapSelection: true,
        });
      });
      expect(element).not.toBeNull();
    }
    const field = (editor.getJSON() as JSONContent).content?.[0];
    const [label, hint] = field?.content ?? [];
    expect(label?.content?.map((node) => node.type)).toEqual(['versions']);
    expect(label?.content?.[0]?.attrs?.versions[0].content).toEqual([
      text('Are you here?'),
    ]);
    expect(hint?.content?.[0]?.attrs?.versions[0].content).toEqual([
      text('Say yes or no'),
    ]);
    expect(() => editor.state.doc.check()).not.toThrow();

    // Enter after the logic in the question goes to the hint, and splits
    // nothing.
    act(() => {
      editor.commands.setTextSelection(startOf('fieldLabel') + 1);
    });
    press(editor, 'Enter');
    expect(editor.state.selection.$from.parent.type.name).toBe('fieldHint');
    expect((editor.getJSON() as JSONContent).content).toHaveLength(1);
  });

  it('reads a field whose question contains inline logic as valid content', async () => {
    const view = renderSections({
      value: doc({
        ...fieldBlock('f1', 'v1'),
        content: [
          {
            type: 'fieldLabel',
            content: [logic(), text(' living or deceased?')],
          },
          { type: 'fieldHint' },
        ],
      }),
      versions: { onActivate: () => undefined },
    });
    const editor = await view.editor();
    expect(() => editor.state.doc.check()).not.toThrow();
    const label = (editor.getJSON() as JSONContent).content?.[0]?.content?.[0];
    expect(label?.content?.map((node) => node.type)).toEqual([
      'versions',
      'text',
    ]);
  });

  it('goes on a new line below a selected block, as every inline insert goes, and says so to the insert tools', async () => {
    const view = renderSections({
      value: doc(fieldBlock('f1', 'v1', 'Your name'), paragraph(text('Hello'))),
      versions: { onActivate: () => undefined },
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      editor.commands.setNodeSelection(0);
    });
    expect(view.insert().canInsertVersions).toBe(true);
    let element: HTMLElement | null = null;
    act(() => {
      element = view.commands().insertVersions({
        meta: META,
        versions: VERSIONS,
      });
    });
    expect(element).not.toBeNull();
    const json: JSONContent = editor.getJSON();
    expect(json.content?.map((node) => node.type)).toEqual([
      'fieldBlock',
      'paragraph',
      'paragraph',
    ]);
    expect(json.content?.[0]).toEqual(fieldBlock('f1', 'v1', 'Your name'));
    expect(json.content?.[1]?.content?.map((node) => node.type)).toEqual([
      'versions',
    ]);
    expect(json.content?.[2]).toEqual(paragraph(text('Hello')));
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it('puts nothing in a field that holds no versions', async () => {
    const commandsRef = createRef<RichTextCommands>();
    render(
      <RichTextEditorField
        id="plain"
        name="plain"
        aria-label="Plain"
        singleLine
        value={doc(paragraph(text('Hello')))}
        commandsRef={commandsRef}
      />,
    );
    await screen.findByRole('textbox', { name: 'Plain' });
    let element: HTMLElement | null = document.body;
    act(() => {
      element =
        commandsRef.current?.insertVersions({
          meta: META,
          versions: VERSIONS,
        }) ?? null;
    });
    expect(element).toBeNull();
  });
});

describe('inlineLogicVersionPreview', () => {
  const words = {
    value: (id: string) => (id === 'name' ? 'Name' : id),
    nested: () => 'Inner',
  };

  it('counts a value as its words, and stops at the limit', () => {
    expect(
      inlineLogicVersionPreview(
        'k',
        [text('ab'), value('name'), text('cdef')],
        words,
        8,
      ),
    ).toEqual({
      key: 'k',
      parts: [
        { kind: 'text', text: 'ab', bold: false, italic: false },
        { kind: 'value', id: 'name' },
        { kind: 'text', text: 'cd', bold: false, italic: false },
      ],
      cut: true,
    });
  });

  it('keeps bold and italic, and has no parts for a version of spaces', () => {
    expect(
      inlineLogicVersionPreview(
        'k',
        [{ type: 'text', text: 'Hi', marks: [{ type: 'bold' }] }],
        words,
      ).parts,
    ).toEqual([{ kind: 'text', text: 'Hi', bold: true, italic: false }]);
    expect(inlineLogicVersionPreview('k', [text('  ')], words).parts).toEqual(
      [],
    );
  });
});
