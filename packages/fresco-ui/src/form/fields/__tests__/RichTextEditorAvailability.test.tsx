import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Editor } from '@tiptap/core';
import {
  Fragment,
  type Mark,
  type Node as ProseMirrorNode,
  Slice,
} from '@tiptap/pm/model';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { JSONContent } from '@tiptap/react';
import { afterEach, describe, expect, it } from 'vitest';

import { OPENS_NOTHING } from '../../../testing/versions';
import { insertAtCaret } from '../richText/allowedHere';
import {
  assetBlockInsertion,
  type RichTextAssetBlockViewProps,
} from '../richText/assetBlockNode';
import { conditionalSectionInsertion } from '../richText/conditionalSectionNode';
import { fieldBlockInsertion } from '../richText/fieldBlockNode';
import {
  sectionCase,
  doc,
  field,
  conditionalSection,
  paragraph,
  paste,
  renderSections,
  text,
} from './sectionEditor';
import { menuOffers, pressMenuItem } from './toolbarMenus';

/**
 * The toolbar offers only what can be done where the caret is, and what is
 * put in goes at the caret, or below the caret's line. With the caret in a
 * field's question or hint, a block goes below the whole field; pasted,
 * dropped or typed there, which would put it in the line itself, it does not
 * go in at all.
 *
 * For every place the caret can be and every control, this checks that one
 * answer comes from each way of asking or acting:
 *
 * - the toolbar button or menu item, or the flag the consumer's insert tools are drawn
 *   with (`RichTextInsertState`);
 * - `editor.can()` of the command the control runs;
 * - running that command (through the toolbar or the consumer's commands);
 * - the control's keyboard shortcut;
 * - its Markdown typing rule, typed at the start of the same line;
 * - pasting the content the control puts in.
 *
 * After every action the field `f1` and the conditional section are whole: nothing
 * split either of them.
 */

const FIELD = field('f1', 'age', 'How old?', 'In years');
const LOGIC = conditionalSection(
  { kind: 'conditions' },
  sectionCase('if', paragraph(text('Shown'))),
);
const VERSIONS: JSONContent = {
  type: 'versions',
  attrs: {
    label: 'Wording depending on whether Name is known',
    summary: 'Name',
    meta: { argument: 'name' },
    versions: [
      { key: 'other', label: 'If known', content: [text('Known')] },
      { key: 'missing', label: 'If not known', content: [] },
    ],
  },
};
const FORM = doc(
  paragraph(text('Intro')),
  { type: 'heading', attrs: { level: 2 }, content: [text('Heading')] },
  {
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph(text('One'))] }],
  },
  FIELD,
  LOGIC,
  { type: 'assetBlock', attrs: { assetId: 'a1' } },
  paragraph(text('Hello '), VERSIONS),
  paragraph(text('End')),
);

function AssetView({ attributes }: RichTextAssetBlockViewProps) {
  return <div data-testid={`asset-${attributes.assetId}`} />;
}

const draw = () =>
  renderSections({
    value: FORM,
    versions: OPENS_NOTHING,
    assetBlocks: { View: AssetView, pick: () => Promise.resolve('a2') },
    toolbarOptions: {
      headings: true,
      lists: true,
      thematicBreak: true,
      links: true,
    },
  });

type View = ReturnType<typeof draw>;

/** The editor drawn, and the one the caret is in (a version's, or the same). */
type Context = Readonly<{ view: View; main: Editor; target: Editor }>;

const setSelection = (
  editor: Editor,
  make: (editor: Editor) => TextSelection | NodeSelection,
) => {
  act(() => {
    editor.view.dispatch(editor.state.tr.setSelection(make(editor)));
  });
};

/** The position `offset` characters into the line that reads `words`. */
const lineAt = (editor: Editor, words: string, offset: number): number => {
  let at: number | null = null;
  editor.state.doc.descendants((node, position) => {
    if (at === null && node.isTextblock && node.textContent === words) {
      at = position + 1 + offset;
    }
    return at === null;
  });
  if (at === null) throw new Error(`no line "${words}"`);
  return at;
};

const caretIn = (words: string, offset: number) => (editor: Editor) =>
  setSelection(editor, (into) =>
    TextSelection.create(into.state.doc, lineAt(into, words, offset)),
  );

const selectFirst = (name: string) => (editor: Editor) => {
  let at: number | null = null;
  editor.state.doc.descendants((node, position) => {
    if (at === null && node.type.name === name) at = position;
    return at === null;
  });
  if (at === null) throw new Error(`no ${name}`);
  const position: number = at;
  setSelection(editor, (into) =>
    NodeSelection.create(into.state.doc, position),
  );
};

const CONTROLS = [
  'bold',
  'italic',
  'link',
  'textStyle',
  'bulletList',
  'orderedList',
  'rule',
  'file',
  'attribute',
  'field',
  'conditionalSection',
  'versions',
] as const;

type ControlName = (typeof CONTROLS)[number];
type Expected = Readonly<Record<ControlName, boolean>>;

const all = (value: boolean): Record<ControlName, boolean> =>
  Object.fromEntries(CONTROLS.map((name) => [name, value])) as Record<
    ControlName,
    boolean
  >;

type Position = Readonly<{
  where: string;
  /** A text caret, at which a Markdown rule can be typed, or a selected block. */
  kind: 'text' | 'block';
  /** Puts the caret; gives back the editor it is in. */
  place: (main: Editor) => Promise<Editor>;
  /** Puts the caret at the start of the same line, for typing a rule. */
  lineStart: (target: Editor) => void;
  expected: Expected;
  /** The controls whose content cannot be typed, pasted or dropped there. */
  onlyFromControl?: readonly ControlName[];
}>;

const onMain =
  (put: (editor: Editor) => void) =>
  (main: Editor): Promise<Editor> => {
    put(main);
    return Promise.resolve(main);
  };

const BLOCK_CONTROLS = ['rule', 'file', 'field', 'conditionalSection'] as const;

// In a field's question or hint: words, bold, italic, values and conditional
// text, and the blocks, which go below the field. No link, and nothing that
// changes the line.
const IN_FIELD_TEXT: Expected = {
  ...all(true),
  link: false,
  textStyle: false,
  bulletList: false,
  orderedList: false,
};

const POSITIONS: readonly Position[] = [
  {
    where: 'inside a paragraph',
    kind: 'text',
    place: onMain(caretIn('Intro', 2)),
    lineStart: caretIn('Intro', 0),
    expected: all(true),
  },
  {
    where: 'inside a list item',
    kind: 'text',
    place: onMain(caretIn('One', 1)),
    lineStart: caretIn('One', 0),
    // A list item holds no field or conditional section. Its first line becomes a
    // heading once it is lifted out of the list, as nothing but a list is
    // ever lifted.
    expected: {
      ...all(true),
      field: false,
      conditionalSection: false,
    },
  },
  {
    where: 'inside a heading',
    kind: 'text',
    place: onMain(caretIn('Heading', 3)),
    lineStart: caretIn('Heading', 0),
    // A heading becomes a paragraph to go in a list.
    expected: all(true),
  },
  {
    where: 'in a field’s question',
    kind: 'text',
    place: onMain(caretIn('How old?', 3)),
    lineStart: caretIn('How old?', 0),
    expected: IN_FIELD_TEXT,
    onlyFromControl: BLOCK_CONTROLS,
  },
  {
    where: 'in a field’s hint',
    kind: 'text',
    place: onMain(caretIn('In years', 2)),
    lineStart: caretIn('In years', 0),
    expected: IN_FIELD_TEXT,
    onlyFromControl: BLOCK_CONTROLS,
  },
  {
    where: 'in a case of a conditional section',
    kind: 'text',
    place: onMain(caretIn('Shown', 2)),
    lineStart: caretIn('Shown', 0),
    expected: all(true),
  },
  {
    where: 'on a selected field',
    kind: 'block',
    place: onMain(selectFirst('fieldBlock')),
    lineStart: () => undefined,
    // Blocks go after it, inline content (values, a set of versions, words)
    // on a new line below it; the controls that change a line have no line
    // to change. Bold and italic go on its question and hint; a link cannot.
    expected: {
      ...all(true),
      link: false,
      textStyle: false,
      bulletList: false,
      orderedList: false,
    },
  },
  {
    where: 'on a selected file',
    kind: 'block',
    place: onMain(selectFirst('assetBlock')),
    lineStart: () => undefined,
    expected: {
      ...all(true),
      bold: false,
      italic: false,
      link: false,
      textStyle: false,
      bulletList: false,
      orderedList: false,
    },
  },
];

const setUp = async (position: Position): Promise<Context> => {
  cleanup();
  const view = draw();
  const main = await view.editor();
  const target = await position.place(main);
  return { view, main, target };
};

const toolbarButton = (name: string | RegExp) =>
  within(screen.getByRole('toolbar')).getByRole('button', { name });

const enabled = (name: string | RegExp) => {
  const button = toolbarButton(name);
  return (
    button.getAttribute('aria-disabled') !== 'true' &&
    !button.hasAttribute('disabled')
  );
};

/** Whether `editor` was made with the command `name`. */
const hasCommand = (editor: Editor, name: string) =>
  name in editor.extensionManager.commands;

/** Presses a key in `editor`, as ProseMirror hears it. */
const pressKey = (
  editor: Editor,
  key: string,
  modifiers: Readonly<{ shift?: boolean; alt?: boolean }> = {},
) => {
  act(() => {
    fireEvent.keyDown(editor.view.dom, {
      key,
      shiftKey: modifiers.shift ?? false,
      altKey: modifiers.alt ?? false,
      // `Mod` is Control in jsdom, as `navigator.platform` is empty.
      ctrlKey: true,
    });
  });
};

/** Types `typed` at the caret, one character at a time, as a keyboard does. */
const typeAtCaret = (editor: Editor, typed: string) => {
  for (const character of typed) {
    act(() => {
      const { from, to } = editor.state.selection;
      const handled = editor.view.someProp('handleTextInput', (handle) =>
        handle(editor.view, from, to, character, () =>
          editor.state.tr.insertText(character, from, to),
        ),
      );
      if (handled !== true) {
        editor.view.dispatch(editor.state.tr.insertText(character, from, to));
      }
    });
  }
};

/** Every node of `content`, depth first. */
const nodesOf = (content: JSONContent): JSONContent[] => [
  content,
  ...(content.content ?? []).flatMap(nodesOf),
];

const textOf = (content: JSONContent): string =>
  nodesOf(content)
    .map((node) => node.text ?? '')
    .join('');

const countOf = (editor: Editor, type: string) =>
  nodesOf(editor.getJSON()).filter((node) => node.type === type).length;

const markedText = (editor: Editor, mark: string, words: string) =>
  nodesOf(editor.getJSON()).some(
    (node) =>
      node.type === 'text' &&
      (node.text ?? '').includes(words) &&
      (node.marks ?? []).some((each) => each.type === mark),
  );

/**
 * The field `f1` and the conditional section are each still one block, with their
 * words in them: no action split either, or moved part of either into
 * another block.
 */
const expectWhole = (main: Editor, action: string) => {
  const nodes = nodesOf(main.getJSON());
  const fields = nodes.filter((node) => node.type === 'fieldBlock');
  const original = fields.filter((node) => node.attrs?.fieldId === 'f1');
  expect({ action, fields: original.length }).toEqual({ action, fields: 1 });
  const [own] = original;
  const parts = own?.content ?? [];
  expect({ action, parts: parts.map((part) => part.type) }).toEqual({
    action,
    parts: ['fieldLabel', 'fieldHint'],
  });
  const [label, hint] = parts;
  expect({ action, label: textOf(label ?? {}) }).toEqual({
    action,
    label: expect.stringMatching(/How[\s\S]*old\?/),
  });
  expect({ action, hint: textOf(hint ?? {}) }).toEqual({
    action,
    hint: expect.stringMatching(/In[\s\S]*years/),
  });
  for (const other of fields.filter((node) => node !== own)) {
    expect({ action, other: textOf(other) }).not.toEqual({
      action,
      other: expect.stringMatching(/old\?|years/),
    });
  }

  const conditionalSections = nodes.filter(
    (node) => node.type === 'conditionalSection',
  );
  const conditions = conditionalSections.filter(
    (node) =>
      (node.attrs?.meta as { kind?: string } | null)?.kind === 'conditions',
  );
  expect({ action, conditionalSections: conditions.length }).toEqual({
    action,
    conditionalSections: 1,
  });
  const [ownLogic] = conditions;
  expect({
    action,
    cases: (ownLogic?.content ?? []).map((part) => part.attrs?.key),
  }).toEqual({ action, cases: ['if'] });
  expect({ action, words: textOf(ownLogic ?? {}) }).toEqual({
    action,
    words: expect.stringMatching(/Sh[\s\S]*own/),
  });
  for (const other of conditionalSections.filter((node) => node !== ownLogic)) {
    expect({ action, other: textOf(other) }).not.toEqual({
      action,
      other: expect.stringMatching(/Sh|own/),
    });
  }
};

type Snapshot = Readonly<{
  main: Editor['state']['doc'];
  target: Editor['state']['doc'];
  marks: readonly Mark[] | null;
}>;

const snapshot = ({ main, target }: Context): Snapshot => ({
  main: main.state.doc,
  target: target.state.doc,
  marks: target.state.storedMarks,
});

/** Whether anything changed since `before`: either text, or the marks to type with. */
const changedSince = ({ main, target }: Context, before: Snapshot) =>
  !main.state.doc.eq(before.main) ||
  !target.state.doc.eq(before.target) ||
  !sameMarks(target.state.storedMarks, before.marks);

const sameMarks = (
  one: readonly Mark[] | null,
  other: readonly Mark[] | null,
) =>
  (one ?? []).length === (other ?? []).length &&
  (one ?? []).every((mark, index) => {
    const matching = (other ?? [])[index];
    return matching !== undefined && mark.eq(matching);
  });

/** The clipboard's HTML for `content`, copied as the editor copies it. */
const blockHtml = (main: Editor, json: JSONContent) => {
  const node = main.schema.nodeFromJSON(json);
  const { dom } = main.view.serializeForClipboard(
    new Slice(Fragment.from(node), 0, 0),
  );
  return dom.innerHTML;
};

/** The clipboard's HTML for words copied from inside a line. */
const inlineHtml = (main: Editor, content: readonly JSONContent[]) => {
  const line = main.schema.nodes.paragraph?.create(
    null,
    content.map((json) => main.schema.nodeFromJSON(json)),
  );
  if (line === undefined) throw new Error('no paragraph');
  const { dom } = main.view.serializeForClipboard(
    new Slice(Fragment.from(line), 1, 1),
  );
  return dom.innerHTML;
};

/**
 * Drops `html` at the caret of `editor`, as the browser's drop event
 * delivers it. jsdom lays nothing out, so the point the pointer is over is
 * read as the caret.
 */
const dropAtCaret = (editor: Editor, html: string) => {
  const { view } = editor;
  const at = editor.state.selection.from;
  const own = Object.getOwnPropertyDescriptor(view, 'posAtCoords');
  view.posAtCoords = () => ({ pos: at, inside: -1 });
  try {
    act(() => {
      fireEvent.drop(view.dom, {
        clientX: 0,
        clientY: 0,
        dataTransfer: {
          getData: (type: string) => (type === 'text/html' ? html : ''),
          types: ['text/html'],
          files: [],
          items: [],
        },
      });
    });
  } finally {
    if (own === undefined) {
      Reflect.deleteProperty(view, 'posAtCoords');
    } else {
      Object.defineProperty(view, 'posAtCoords', own);
    }
  }
};

/** Where the first node that `matches` is in `editor`, or null. */
const positionOf = (
  editor: Editor,
  matches: (node: ProseMirrorNode) => boolean,
): number | null => {
  let found: number | null = null;
  editor.state.doc.descendants((node, position) => {
    if (found === null && matches(node)) found = position;
    return found === null;
  });
  return found;
};

/** The words of `content` between `from` and `to`, as one run. */
const wordsBetween = (content: ProseMirrorNode, from: number, to: number) =>
  content.textBetween(from, to, '', () => '');

/**
 * The node put in at `at` (in the document of `target` now) went exactly
 * where the selection of `before` was: with the same words before and after
 * it as there were before and after the caret (or the selected block), and
 * in the node the caret's line stands in (a block, splitting the line),
 * the line itself (inline content), or a new line below the selected block.
 * Never in an ancestor further out, before or after the whole list or field
 * the caret was in.
 */
const expectAtCaret = (
  target: Editor,
  before: Editor['state'],
  at: number | null,
  action: string,
) => {
  expect({ action, found: at !== null }).toEqual({ action, found: true });
  if (at === null) return;
  const after = target.state.doc;
  const node = after.nodeAt(at);
  if (node === null) throw new Error('nothing at the position found');
  const { selection } = before;
  const selected =
    selection instanceof NodeSelection && !selection.node.isInline;
  const caret = selected ? selection.to : selection.from;
  const $caret = before.doc.resolve(caret);
  const depth = selected
    ? $caret.depth + (node.isInline ? 1 : 0)
    : $caret.depth - (node.isInline ? 0 : 1);
  const end = at + node.nodeSize;
  expect({
    action,
    before: wordsBetween(after, 0, at),
    after: wordsBetween(after, end, after.content.size),
    depth: after.resolve(at).depth,
  }).toEqual({
    action,
    before: wordsBetween(before.doc, 0, caret),
    after: wordsBetween(before.doc, caret, before.doc.content.size),
    depth,
  });
};

const marked = (mark: JSONContent['marks']): JSONContent => ({
  type: 'text',
  text: 'Pasted',
  marks: mark,
});

type Control = Readonly<{
  /** The control's state, or the flag the insert tools are given. */
  shown: (context: Context) => boolean | Promise<boolean>;
  /**
   * `editor.can()` of the command the control runs. Absent where the
   * command is not one a test can name (the versions command is the
   * editor's own): there, running it is the check.
   */
  can?: (editor: Editor) => boolean;
  /**
   * Runs the control, as the toolbar or the insert tools do. Gives back
   * whether it did something, where that is not a change to the text (a
   * popover that opens); otherwise the text is compared.
   */
  run: (context: Context) => boolean | void | Promise<void>;
  /** The control's keyboard shortcut, and the command it runs. */
  key?: Readonly<{
    key: string;
    shift?: boolean;
    alt?: boolean;
    can: (editor: Editor) => boolean;
  }>;
  /** The control's Markdown typing rule, and when it should fire. */
  rule?: Readonly<{
    typed: string;
    can: (editor: Editor) => boolean;
    fired: (context: Context, before: Snapshot) => boolean;
  }>;
  /** What pasting the content the control puts in should bring. */
  paste?: Readonly<{
    /**
     * Only at a text caret. For a mark: over a selected block the control
     * marks the block's own words, while pasted words go on a new line
     * below it, which is not the same action.
     */
    textOnly?: boolean;
    html: (main: Editor) => string;
    count: (target: Editor) => number;
    /**
     * Where the node pasted went, for content put in as a node (not a
     * mark): checked to be exactly at the caret (see `expectAtCaret`).
     */
    find?: (target: Editor) => number | null;
  }>;
}>;

const canRun = (
  editor: Editor,
  name: string,
  ask: (can: ReturnType<Editor['can']>) => boolean,
) => hasCommand(editor, name) && ask(editor.can());

const notInAList = (editor: Editor) =>
  !editor.isActive('bulletList') && !editor.isActive('orderedList');

/** The line the caret is in, as JSON. */
const caretLine = (editor: Editor) => {
  const { $from } = editor.state.selection;
  return {
    type: $from.parent.type.name,
    attrs: $from.parent.attrs,
    words: $from.parent.textContent,
  };
};

const CONTROL: Readonly<Record<ControlName, Control>> = {
  bold: {
    shown: () => enabled('Bold'),
    can: (editor) => canRun(editor, 'toggleBold', (can) => can.toggleBold()),
    run: ({ target }) => {
      fireEvent.click(toolbarButton('Bold'));
      void target;
    },
    key: {
      key: 'b',
      can: (editor) => canRun(editor, 'toggleBold', (can) => can.toggleBold()),
    },
    rule: {
      typed: '**ab**',
      can: (editor) => canRun(editor, 'toggleBold', (can) => can.toggleBold()),
      fired: ({ target }) => markedText(target, 'bold', 'ab'),
    },
    paste: {
      textOnly: true,
      html: (main) => inlineHtml(main, [marked([{ type: 'bold' }])]),
      count: (target) => (markedText(target, 'bold', 'Pasted') ? 1 : 0),
    },
  },
  italic: {
    shown: () => enabled('Italic'),
    can: (editor) =>
      canRun(editor, 'toggleItalic', (can) => can.toggleItalic()),
    run: () => {
      fireEvent.click(toolbarButton('Italic'));
    },
    key: {
      key: 'i',
      can: (editor) =>
        canRun(editor, 'toggleItalic', (can) => can.toggleItalic()),
    },
    rule: {
      typed: '*ab*',
      can: (editor) =>
        canRun(editor, 'toggleItalic', (can) => can.toggleItalic()),
      fired: ({ target }) => markedText(target, 'italic', 'ab'),
    },
    paste: {
      textOnly: true,
      html: (main) => inlineHtml(main, [marked([{ type: 'italic' }])]),
      count: (target) => (markedText(target, 'italic', 'Pasted') ? 1 : 0),
    },
  },
  link: {
    shown: () => enabled(/^(Add|Edit) link$/),
    can: (editor) =>
      editor.schema.marks.link !== undefined &&
      canRun(editor, 'setMark', (can) => can.setMark('link')),
    // The button opens the popover, whose Apply runs `setLink`: an address
    // is given and applied, and the link goes on (on the words to type
    // next, at a caret).
    run: (context) => {
      const before = snapshot(context);
      act(() => {
        fireEvent.click(toolbarButton(/^(Add|Edit) link$/));
      });
      const address = screen.queryByRole('textbox', { name: 'Link URL' });
      if (address === null) return false;
      const form = address.closest('form');
      if (form === null) throw new Error('the link popover has no form');
      act(() => {
        fireEvent.change(address, {
          target: { value: 'https://example.com' },
        });
      });
      act(() => {
        fireEvent.submit(form);
      });
      return changedSince(context, before);
    },
    rule: {
      // Typed addresses become links (autolink).
      typed: 'https://example.com ',
      can: (editor) =>
        editor.schema.marks.link !== undefined &&
        canRun(editor, 'setMark', (can) => can.setMark('link')),
      fired: ({ target }) => markedText(target, 'link', 'example.com'),
    },
    paste: {
      textOnly: true,
      html: (main) =>
        inlineHtml(main, [
          marked([{ type: 'link', attrs: { href: 'https://example.com' } }]),
        ]),
      count: (target) => (markedText(target, 'link', 'Pasted') ? 1 : 0),
    },
  },
  textStyle: {
    shown: () => enabled(/^Text style:/),
    can: (editor) =>
      canRun(editor, 'setParagraph', (can) => can.setParagraph()) ||
      [1, 2, 3, 4].some((level) =>
        canRun(editor, 'setHeading', (can) =>
          can.setHeading({ level: level as 1 | 2 | 3 | 4 }),
        ),
      ),
    // What the Text style menu runs, picking a third-level heading.
    run: ({ target }) => {
      act(() => {
        if (hasCommand(target, 'setHeading')) {
          target.chain().focus().setHeading({ level: 3 }).run();
        }
      });
    },
    key: {
      key: '3',
      alt: true,
      can: (editor) =>
        canRun(editor, 'toggleHeading', (can) =>
          can.toggleHeading({ level: 3 }),
        ),
    },
    rule: {
      typed: '### ',
      can: (editor) =>
        canRun(editor, 'setHeading', (can) => can.setHeading({ level: 3 })),
      fired: ({ target }) => {
        const line = caretLine(target);
        return (
          line.type === 'heading' &&
          line.attrs.level === 3 &&
          !line.words.includes('###')
        );
      },
    },
  },
  bulletList: {
    shown: () => menuOffers(userEvent.setup(), 'List', /^Bullet list/),
    can: (editor) =>
      canRun(editor, 'toggleBulletList', (can) => can.toggleBulletList()),
    run: () => pressMenuItem(userEvent.setup(), 'List', /^Bullet list/),
    key: {
      key: '8',
      shift: true,
      can: (editor) =>
        canRun(editor, 'toggleBulletList', (can) => can.toggleBulletList()),
    },
    // The rule only makes a list, where the line is in none.
    rule: {
      typed: '- ',
      can: (editor) =>
        notInAList(editor) &&
        canRun(editor, 'toggleBulletList', (can) => can.toggleBulletList()),
      fired: ({ target }) =>
        target.isActive('bulletList') && !caretLine(target).words.includes('-'),
    },
  },
  orderedList: {
    shown: () => menuOffers(userEvent.setup(), 'List', /^Numbered list/),
    can: (editor) =>
      canRun(editor, 'toggleOrderedList', (can) => can.toggleOrderedList()),
    run: () => pressMenuItem(userEvent.setup(), 'List', /^Numbered list/),
    key: {
      key: '7',
      shift: true,
      can: (editor) =>
        canRun(editor, 'toggleOrderedList', (can) => can.toggleOrderedList()),
    },
    rule: {
      typed: '1. ',
      can: (editor) =>
        notInAList(editor) &&
        canRun(editor, 'toggleOrderedList', (can) => can.toggleOrderedList()),
      fired: ({ target }) =>
        target.isActive('orderedList') &&
        !caretLine(target).words.includes('1.'),
    },
  },
  rule: {
    shown: () => menuOffers(userEvent.setup(), 'Insert', /^Horizontal line/),
    can: (editor) =>
      canRun(editor, 'setHorizontalRule', (can) => can.setHorizontalRule()),
    run: () => pressMenuItem(userEvent.setup(), 'Insert', /^Horizontal line/),
    rule: {
      typed: '---',
      // Typed at the start of a line, the rule goes where it was typed, before
      // the words. The command puts it after the line instead, so it can run
      // in a list item, whose first block has to be a paragraph, where the
      // typed rule cannot.
      can: ({ schema, state: { selection } }) => {
        const { $from } = selection;
        const type = schema.nodes.horizontalRule;
        const index = $from.index(-1);
        return (
          type !== undefined &&
          $from.node(-1).canReplaceWith(index, index, type)
        );
      },
      fired: ({ target }, before) =>
        countOf(target, 'horizontalRule') >
        nodesOf(before.target.toJSON() as JSONContent).filter(
          (node) => node.type === 'horizontalRule',
        ).length,
    },
    paste: {
      html: (main) => blockHtml(main, { type: 'horizontalRule' }),
      count: (target) => countOf(target, 'horizontalRule'),
      find: (target) =>
        positionOf(target, (node) => node.type.name === 'horizontalRule'),
    },
  },
  file: {
    shown: async () => {
      const user = userEvent.setup();
      const states: boolean[] = [];
      for (const item of [/^Image/, /^Audio/, /^Video/]) {
        states.push(await menuOffers(user, 'Insert', item));
      }
      // The three kinds of file are one decision.
      expect(new Set(states).size).toBe(1);
      return states[0] ?? false;
    },
    can: (editor) => editor.can().command(assetBlockInsertion('x')),
    // What the file items run once a file is picked.
    run: ({ target }) => {
      act(() => {
        target.commands.command(assetBlockInsertion('a2'));
      });
    },
    paste: {
      html: (main) =>
        blockHtml(main, { type: 'assetBlock', attrs: { assetId: 'pasted' } }),
      count: (target) => countOf(target, 'assetBlock'),
      find: (target) =>
        positionOf(target, (node) => node.attrs.assetId === 'pasted'),
    },
  },
  attribute: {
    shown: ({ view }) => view.insert().canInsertInline,
    can: (editor) =>
      editor
        .can()
        .command(insertAtCaret({ type: 'inlineValue', attrs: { id: 'name' } })),
    run: ({ view }) => {
      act(() => {
        view.commands().insertInlineValue('name');
      });
    },
    paste: {
      html: (main) =>
        inlineHtml(main, [{ type: 'inlineValue', attrs: { id: 'name' } }]),
      count: (target) => countOf(target, 'inlineValue'),
      find: (target) =>
        positionOf(target, (node) => node.type.name === 'inlineValue'),
    },
  },
  field: {
    shown: ({ view }) => view.insert().canInsertFieldBlocks,
    can: (editor) =>
      editor
        .can()
        .command(
          fieldBlockInsertion({ fieldId: 'x', variable: '' }, 'editable'),
        ),
    run: ({ view }) => {
      act(() => {
        view.commands().insertFieldBlock({ fieldId: 'n', variable: '' });
      });
    },
    key: {
      key: 'f',
      shift: true,
      can: (editor) =>
        editor
          .can()
          .command(
            fieldBlockInsertion({ fieldId: 'x', variable: '' }, 'editable'),
          ),
    },
    paste: {
      html: (main) => blockHtml(main, field('src', 'name', 'Your name?')),
      count: (target) => countOf(target, 'fieldBlock'),
      find: (target) =>
        positionOf(
          target,
          (node) =>
            node.type.name === 'fieldBlock' &&
            node.textContent.includes('Your name?'),
        ),
    },
  },
  conditionalSection: {
    shown: ({ view }) => view.insert().canInsertConditionalSections,
    can: (editor) =>
      editor
        .can()
        .command(conditionalSectionInsertion(null, [{ key: 'a', meta: null }])),
    run: ({ view }) => {
      act(() => {
        view
          .commands()
          .insertConditionalSection(null, [{ key: 'a', meta: null }]);
      });
    },
    paste: {
      html: (main) =>
        blockHtml(
          main,
          conditionalSection(
            { kind: 'pasted' },
            sectionCase('if', paragraph(text('Pasted'))),
          ),
        ),
      count: (target) => countOf(target, 'conditionalSection'),
      find: (target) =>
        positionOf(
          target,
          (node) =>
            node.type.name === 'conditionalSection' &&
            (node.attrs.meta as { kind?: string } | null)?.kind === 'pasted',
        ),
    },
  },
  versions: {
    shown: ({ view }) => view.insert().canInsertVersions,
    run: ({ view }) => {
      act(() => {
        view.commands().insertVersions({
          meta: null,
          versions: [{ key: 'k', label: 'K' }],
        });
      });
    },
    // A set of versions pasted over a selected block is the content the
    // conditional text control puts in, so it is checked there too.
    paste: {
      html: (main) =>
        inlineHtml(main, [
          {
            ...VERSIONS,
            attrs: { ...VERSIONS.attrs, label: 'Pasted versions' },
          },
        ]),
      count: (target) => countOf(target, 'versions'),
      find: (target) =>
        positionOf(
          target,
          (node) =>
            node.type.name === 'versions' &&
            node.attrs.label === 'Pasted versions',
        ),
    },
  },
};

const CASES = POSITIONS.flatMap((position) =>
  CONTROLS.map((control) => ({
    where: position.where,
    control,
    position,
  })),
);

afterEach(() => {
  cleanup();
});

describe('what each control can do at the caret', () => {
  it.each(CASES)(
    '$control $where: the toolbar, the command, its key, its rule and paste agree',
    async ({ position, control: name }) => {
      const control = CONTROL[name];
      const expected = position.expected[name];
      const inTheLine =
        expected && position.onlyFromControl?.includes(name) !== true;

      // The toolbar (or the insert tools' flag), and `editor.can()` of the
      // command the control runs.
      let context = await setUp(position);
      const shown = await control.shown(context);
      expect({ shown }).toEqual({ shown: expected });
      if (control.can !== undefined) {
        expect({ can: control.can(context.target) }).toEqual({
          can: expected,
        });
      }

      // Running the control changes the text exactly where it is
      // available, and splits nothing.
      let before = snapshot(context);
      const did = await control.run(context);
      expect({
        ran: typeof did === 'boolean' ? did : changedSince(context, before),
      }).toEqual({
        ran: expected,
      });
      expectWhole(context.main, 'run');

      // Its keyboard shortcut does what its command can do there.
      if (control.key !== undefined) {
        context = await setUp(position);
        const { key, shift, alt, can } = control.key;
        const canKey = can(context.target);
        // The command the key runs is the control's own, or one that is
        // available exactly where the control is.
        expect({ keyCan: canKey }).toEqual({ keyCan: expected });
        before = snapshot(context);
        pressKey(context.target, key, { shift, alt });
        expect({ key: changedSince(context, before) }).toEqual({
          key: canKey,
        });
        expectWhole(context.main, 'key');
      }

      // Its Markdown rule, typed at the start of the line, fires where what
      // it makes can go there.
      if (control.rule !== undefined && position.kind === 'text') {
        context = await setUp(position);
        position.lineStart(context.target);
        const canRule =
          control.rule.can(context.target) &&
          position.onlyFromControl?.includes(name) !== true;
        before = snapshot(context);
        typeAtCaret(context.target, control.rule.typed);
        expect({ rule: control.rule.fired(context, before) }).toEqual({
          rule: canRule,
        });
        expectWhole(context.main, 'rule');
      }

      // Pasting what the control puts in brings it where it can stand at the
      // caret, and only its words (or nothing) where it cannot.
      if (
        control.paste !== undefined &&
        (position.kind === 'text' || control.paste.textOnly !== true)
      ) {
        context = await setUp(position);
        const html = control.paste.html(context.main);
        const count = control.paste.count(context.target);
        const beforePaste = context.target.state;
        act(() => {
          paste(context.target, html);
        });
        expect({
          pasted: control.paste.count(context.target) > count,
        }).toEqual({ pasted: inTheLine });
        if (inTheLine && control.paste.find !== undefined) {
          expectAtCaret(
            context.target,
            beforePaste,
            control.paste.find(context.target),
            'paste',
          );
        }
        expectWhole(context.main, 'paste');
      }

      // Dropping it at the caret does the same. Only at a text caret: a
      // drop lands at a point, not on a selected block.
      if (control.paste !== undefined && position.kind === 'text') {
        context = await setUp(position);
        const html = control.paste.html(context.main);
        const count = control.paste.count(context.target);
        const beforeDrop = context.target.state;
        dropAtCaret(context.target, html);
        expect({
          dropped: control.paste.count(context.target) > count,
        }).toEqual({ dropped: inTheLine });
        if (inTheLine && control.paste.find !== undefined) {
          expectAtCaret(
            context.target,
            beforeDrop,
            control.paste.find(context.target),
            'drop',
          );
        }
        expectWhole(context.main, 'drop');
      }
    },
  );
});

describe('a block put in from a field’s question or hint', () => {
  const cases = POSITIONS.filter(({ where }) => /question|hint/.test(where));
  /** The place of the field `f1` among the blocks of the text. */
  const indexOfField = (main: Editor) => {
    let index = -1;
    main.state.doc.forEach((node, _offset, at) => {
      if (node.attrs.fieldId === 'f1') index = at;
    });
    return index;
  };

  it.each(cases)(
    '$where, goes right below the field, and a new field takes the caret',
    async (position) => {
      const { view, main } = await setUp(position);
      const below = indexOfField(main) + 1;
      const blocks = main.state.doc.childCount;

      act(() => {
        view.commands().insertFieldBlock({ fieldId: 'n', variable: '' });
      });

      expect(main.state.doc.childCount).toBe(blocks + 1);
      expect(main.state.doc.child(below).attrs.fieldId).toBe('n');
      const { $from } = main.state.selection;
      expect($from.parent.type.name).toBe('fieldLabel');
      expect($from.node(-1).attrs.fieldId).toBe('n');
      expectWhole(main, 'field');
    },
  );

  it.each(cases)(
    '$where, a conditional section goes right below the field',
    async (position) => {
      const { view, main } = await setUp(position);
      const below = indexOfField(main) + 1;

      act(() => {
        view
          .commands()
          .insertConditionalSection(null, [{ key: 'a', meta: null }]);
      });

      expect(main.state.doc.child(below).type.name).toBe('conditionalSection');
      expectWhole(main, 'conditional section');
    },
  );
});
