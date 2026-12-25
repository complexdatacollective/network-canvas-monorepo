import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { JSONContent } from '@tiptap/react';
import { describe, expect, it } from 'vitest';

import { OPENS_NOTHING } from '../../../testing/versions';
import { assetBlockInsertion } from '../richText/assetBlockNode';
import type { RichTextAssetBlockViewProps } from '../richText/assetBlockNode';
import { conditionalSectionInsertion } from '../richText/conditionalSectionNode';
import { fieldBlockInsertion } from '../richText/fieldBlockNode';
import {
  sectionCase,
  doc,
  field,
  json,
  conditionalSection,
  paragraph,
  paste,
  press,
  renderSections,
  text,
} from './sectionEditor';
import { menuOffers } from './toolbarMenus';

/**
 * Josh's ruling of 2 December 2026: the toolbar offers only what can be done
 * where the caret is, and nothing is put in anywhere else. Each control's
 * state, the command it runs (`editor.can()`), its key, and a paste give
 * one answer at every place the caret can be, and nothing splits a field.
 */

const FIELD = field('f1', 'age', 'How old?', 'In years');
const LOGIC = conditionalSection(
  { kind: 'conditions' },
  sectionCase('if', paragraph(text('Shown'))),
);
const FORM = doc(
  paragraph(text('Intro')),
  {
    type: 'heading',
    attrs: { level: 2 },
    content: [text('Heading')],
  },
  {
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph(text('One'))] }],
  },
  FIELD,
  LOGIC,
  { type: 'assetBlock', attrs: { assetId: 'a1' } },
  paragraph(text('End')),
);

function AssetView({ attributes }: RichTextAssetBlockViewProps) {
  return <div data-testid={`asset-${attributes.assetId}`} />;
}

const render = () =>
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

type Caret = (editor: Editor) => void;

/** Puts the caret `offset` characters into the line that reads `words`. */
const caretIn =
  (words: string, offset: number): Caret =>
  (editor) => {
    let at: number | null = null;
    editor.state.doc.descendants((node, position) => {
      if (at === null && node.isTextblock && node.textContent === words) {
        at = position + 1 + offset;
      }
    });
    if (at === null) throw new Error(`no line "${words}"`);
    const position: number = at;
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          TextSelection.create(editor.state.doc, position),
        ),
      );
    });
  };

/** Selects the first block of the type `name`. */
const selected =
  (name: string): Caret =>
  (editor) => {
    let at: number | null = null;
    editor.state.doc.descendants((node, position) => {
      if (at === null && node.type.name === name) at = position;
      return at === null;
    });
    if (at === null) throw new Error(`no ${name}`);
    const position: number = at;
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, position),
        ),
      );
    });
  };

type Expected = Readonly<{
  field: boolean;
  logic: boolean;
  rule: boolean;
  file: boolean;
  bullet: boolean;
  textStyle: boolean;
}>;

const CARETS: readonly Readonly<{
  where: string;
  caret: Caret;
  expected: Expected;
  /** Whether a pasted field arrives as one; as `expected.field` if absent. */
  pastedField?: boolean;
}>[] = [
  {
    where: 'inside a paragraph',
    caret: caretIn('Intro', 2),
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: true,
      textStyle: true,
    },
  },
  {
    where: 'inside a heading',
    caret: caretIn('Heading', 3),
    // A heading becomes a paragraph to go in a list.
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: true,
      textStyle: true,
    },
  },
  {
    where: 'inside a list item',
    caret: caretIn('One', 1),
    // A list item holds no field or conditional section. Its first line becomes a
    // heading once it is lifted out of the list.
    expected: {
      field: false,
      logic: false,
      rule: true,
      file: true,
      bullet: true,
      textStyle: true,
    },
  },
  {
    where: 'in a field’s question',
    caret: caretIn('How old?', 3),
    // A block goes below the field; what is pasted goes in at the caret, so
    // it arrives as words.
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: false,
      textStyle: false,
    },
    pastedField: false,
  },
  {
    where: 'in a field’s hint',
    caret: caretIn('In years', 2),
    // A block goes below the field; what is pasted goes in at the caret, so
    // it arrives as words.
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: false,
      textStyle: false,
    },
    pastedField: false,
  },
  {
    where: 'in a case of a conditional section',
    caret: caretIn('Shown', 2),
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: true,
      textStyle: true,
    },
  },
  {
    where: 'on a selected field',
    caret: selected('fieldBlock'),
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: false,
      textStyle: false,
    },
  },
  {
    where: 'on a selected file',
    caret: selected('assetBlock'),
    expected: {
      field: true,
      logic: true,
      rule: true,
      file: true,
      bullet: false,
      textStyle: false,
    },
  },
];

const control = (name: string | RegExp) =>
  within(screen.getByRole('toolbar')).getByRole('button', { name });

const enabled = (name: string | RegExp) =>
  control(name).getAttribute('aria-disabled') !== 'true';

/** Every node of `content`, depth first. */
const nodesOf = (content: JSONContent): JSONContent[] => [
  content,
  ...(content.content ?? []).flatMap(nodesOf),
];

/** The field `f1` and the conditional section, as they are now. */
const originals = (editor: Editor) => {
  const nodes = nodesOf(json(editor));
  return {
    field: nodes.filter(
      (node) => node.type === 'fieldBlock' && node.attrs?.fieldId === 'f1',
    ),
    // Fields made from a split carry a new id and part of the question.
    splitHalves: nodes.filter(
      (node) =>
        node.type === 'fieldBlock' &&
        node.attrs?.fieldId !== 'f1' &&
        JSON.stringify(node).includes('old?'),
    ),
  };
};

/** The clipboard's HTML for a field `src` copied on its own. */
const copiedField = (editor: Editor) => {
  const source = field('src', 'name', 'Your name?');
  const node = editor.schema.nodeFromJSON(source);
  const { dom } = editor.view.serializeForClipboard(
    editor.state.doc.type.create(null, node).slice(0, node.nodeSize),
  );
  return dom.innerHTML;
};

const fieldBlockCount = (editor: Editor) =>
  nodesOf(json(editor)).filter((node) => node.type === 'fieldBlock').length;

describe('what can be put in or changed at the caret', () => {
  it.each(CARETS)(
    'gives one answer from the toolbar, the command, the key and paste $where',
    async ({ caret, expected, pastedField = expected.field }) => {
      const view = render();
      const editor = await view.editor();
      const reset = () => {
        act(() => {
          editor.commands.setContent(FORM);
        });
        caret(editor);
      };
      reset();

      // The toolbar, and the command each control runs.
      const user = userEvent.setup();
      const can = editor.can();
      const answers = {
        field: [
          view.insert().canInsertFieldBlocks,
          can.command(
            fieldBlockInsertion({ fieldId: 'x', variable: '' }, 'editable'),
          ),
        ],
        logic: [
          view.insert().canInsertConditionalSections,
          can.command(
            conditionalSectionInsertion(null, [{ key: 'a', meta: null }]),
          ),
        ],
        rule: [
          await menuOffers(user, 'Insert', /^Horizontal line/),
          can.setHorizontalRule(),
        ],
        file: [
          await menuOffers(user, 'Insert', /^Image/),
          can.command(assetBlockInsertion('x')),
        ],
        bullet: [
          await menuOffers(user, 'List', /^Bullet list/),
          can.toggleBulletList(),
        ],
        textStyle: [
          enabled(/^Text style:/),
          can.setParagraph() || can.setHeading({ level: 2 }),
        ],
      };
      for (const [name, [shown, command]] of Object.entries(answers)) {
        const wanted = expected[name as keyof Expected];
        expect({ name, shown }).toEqual({ name, shown: wanted });
        expect({ name, command }).toEqual({ name, command: wanted });
      }

      // The keys: Mod-Shift-F puts a field in exactly where the Field
      // button would, and Mod-Shift-8 makes a list where Bullet list would.
      const fields = fieldBlockCount(editor);
      press(editor, 'f', { mod: true, shift: true });
      expect(fieldBlockCount(editor) > fields).toBe(expected.field);
      expect(originals(editor).field).toEqual([FIELD]);
      expect(originals(editor).splitHalves).toEqual([]);

      reset();
      const before = editor.state.doc;
      press(editor, '8', { mod: true, shift: true });
      expect(editor.state.doc.eq(before)).toBe(!expected.bullet);

      // A rule and a file go in only where their menu items are available,
      // and neither splits a field.
      reset();
      act(() => {
        editor.commands.setHorizontalRule();
      });
      expect(originals(editor).field).toEqual([FIELD]);
      expect(originals(editor).splitHalves).toEqual([]);
      reset();
      const beforeFile = editor.state.doc;
      act(() => {
        editor.commands.command(assetBlockInsertion('a2'));
      });
      expect(editor.state.doc.eq(beforeFile)).toBe(!expected.file);
      expect(originals(editor).field).toEqual([FIELD]);
      expect(originals(editor).splitHalves).toEqual([]);

      // Pasting a field: it arrives as a field where one can go, and as
      // its words where none can, never beside the line or block.
      reset();
      const html = copiedField(editor);
      const pastedFields = fieldBlockCount(editor);
      paste(editor, html);
      expect(fieldBlockCount(editor) > pastedFields).toBe(pastedField);
      // In the field's own question or hint, its words join that line.
      expect(originals(editor).field).toHaveLength(1);
      expect(originals(editor).splitHalves).toEqual([]);
      cleanup();
    },
  );

  it('puts a field in below the caret’s line, which stays whole: in place of an empty line, and after a selected block', async () => {
    const view = render();
    const editor = await view.editor();
    const insertAt = (caret: Caret) => {
      act(() => {
        editor.commands.setContent(
          doc(paragraph(text('Intro')), paragraph(), FIELD),
        );
      });
      caret(editor);
      act(() => {
        view.commands().insertFieldBlock({ fieldId: 'n', variable: '' });
      });
      return (json(editor).content ?? []).map((node) =>
        node.type === 'fieldBlock'
          ? `field ${String(node.attrs?.fieldId)}`
          : `${node.type ?? ''} ${(node.content ?? []).map((part) => part.text ?? '').join('')}`.trim(),
      );
    };
    const emptyLine: Caret = (into) => {
      act(() => {
        into.commands.setTextSelection(1 + 'Intro'.length + 2);
      });
    };

    expect(insertAt(emptyLine)).toEqual([
      'paragraph Intro',
      'field n',
      'field f1',
    ]);
    for (const offset of [0, 2]) {
      expect(insertAt(caretIn('Intro', offset))).toEqual([
        'paragraph Intro',
        'field n',
        'paragraph',
        'field f1',
      ]);
    }
    // Ending the text, it brings a line to type in below it.
    expect(insertAt(selected('fieldBlock'))).toEqual([
      'paragraph Intro',
      'paragraph',
      'field f1',
      'field n',
      'paragraph',
    ]);
  });

  it('makes a rule from typed `---` only where one can stand in place of the line', async () => {
    const view = render();
    const editor = await view.editor();
    const user = userEvent.setup();
    const typeRule = async (start: JSONContent, caret: Caret) => {
      act(() => {
        editor.commands.setContent(start);
      });
      caret(editor);
      const available = await menuOffers(user, 'Insert', /^Horizontal line/);
      for (const character of '---') {
        act(() => {
          const { from, to } = editor.state.selection;
          const handled = editor.view.someProp('handleTextInput', (handle) =>
            handle(editor.view, from, to, character, () =>
              editor.state.tr.insertText(character, from, to),
            ),
          );
          if (handled !== true) {
            editor.view.dispatch(
              editor.state.tr.insertText(character, from, to),
            );
          }
        });
      }
      const made = nodesOf(json(editor)).some(
        (node) => node.type === 'horizontalRule',
      );
      return { available, made };
    };
    const emptyLineAt =
      (index: number): Caret =>
      (into) => {
        let seen = 0;
        let at: number | null = null;
        into.state.doc.descendants((node, position) => {
          if (at !== null || !node.isTextblock) return at === null;
          if (seen === index) at = position + 1;
          seen += 1;
          return false;
        });
        if (at === null) throw new Error('no such line');
        const position: number = at;
        act(() => {
          into.view.dispatch(
            into.state.tr.setSelection(
              TextSelection.create(into.state.doc, position),
            ),
          );
        });
      };

    // An empty paragraph: the line becomes the rule.
    expect(
      await typeRule(
        doc(paragraph(text('Intro')), paragraph()),
        emptyLineAt(1),
      ),
    ).toEqual({ available: true, made: true });
    // The first line of a list item must be a paragraph.
    expect(
      await typeRule(
        doc({
          type: 'bulletList',
          content: [{ type: 'listItem', content: [paragraph()] }],
        }),
        emptyLineAt(0),
      ),
    ).toEqual({ available: false, made: false });
    // A field's empty question: Horizontal line in the Insert menu puts a rule
    // below the field, but typing puts one in place of the line, which a field
    // cannot hold.
    expect(
      await typeRule(doc(paragraph(text('Intro')), field('f1', 'age')), (e) => {
        let at = 0;
        e.state.doc.descendants((node, position) => {
          if (node.type.name === 'fieldLabel') at = position + 1;
        });
        act(() => {
          e.commands.setTextSelection(at);
        });
      }),
    ).toEqual({ available: true, made: false });
  });

  it('puts a file or an emoji below a selected field, and never in place of it', async () => {
    const view = render();
    const editor = await view.editor();
    selected('fieldBlock')(editor);
    act(() => {
      editor.commands.command(assetBlockInsertion('a2'));
    });
    const types = (json(editor).content ?? []).map((node) => node.type);
    expect(types.slice(3, 6)).toEqual([
      'fieldBlock',
      'assetBlock',
      'conditionalSection',
    ]);

    act(() => {
      editor.commands.setContent(FORM);
    });
    selected('fieldBlock')(editor);
    act(() => {
      view.commands().insertContent({ type: 'text', text: '🙂' });
    });
    const after = json(editor).content ?? [];
    expect(after[3]).toEqual(FIELD);
    expect(after[4]).toEqual(paragraph(text('🙂')));
  });

  it('puts what is put in, typed or pasted below a rule selected in a list item, and keeps the rule', async () => {
    const LISTED = doc(
      paragraph(text('Intro')),
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [paragraph(text('One')), { type: 'horizontalRule' }],
          },
        ],
      },
      paragraph(text('End')),
    );
    const withRule = (...after: JSONContent[]) =>
      doc(
        paragraph(text('Intro')),
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                paragraph(text('One')),
                { type: 'horizontalRule' },
                ...after,
              ],
            },
          ],
        },
        paragraph(text('End')),
      );
    const view = renderSections({
      value: LISTED,
      toolbarOptions: { lists: true, thematicBreak: true },
    });
    const editor = await view.editor();

    const ways: readonly Readonly<{ way: string; act: () => void }>[] = [
      {
        way: 'a value',
        act: () => view.commands().insertInlineValue('name'),
      },
      {
        way: 'typing',
        act: () => {
          const { from, to } = editor.state.selection;
          editor.view.someProp('handleTextInput', (handle) =>
            handle(editor.view, from, to, 'Z', () =>
              editor.state.tr.insertText('Z', from, to),
            ),
          );
        },
      },
      { way: 'a paste', act: () => paste(editor, '<p>Pasted words</p>') },
    ];
    const results = ways.map(({ way, act: put }) => {
      act(() => {
        editor.commands.setContent(LISTED);
      });
      selected('horizontalRule')(editor);
      const available = view.insert().canInsertInline;
      act(put);
      return { way, available, rules: json(editor) };
    });

    expect(results).toEqual([
      {
        way: 'a value',
        available: true,
        rules: withRule(
          paragraph({ type: 'inlineValue', attrs: { id: 'name' } }),
        ),
      },
      { way: 'typing', available: true, rules: withRule(paragraph(text('Z'))) },
      {
        way: 'a paste',
        available: true,
        rules: withRule(paragraph(text('Pasted words'))),
      },
    ]);
  });

  it('names Mod-Shift-F among the keys only where it adds a field', async () => {
    const view = render();
    const editor = await view.editor();
    const named = () =>
      (editor.view.dom.getAttribute('aria-keyshortcuts') ?? '')
        .split(' ')
        .some((key) => key.endsWith('+Shift+F'));
    const described = () =>
      /Shift\+F to add a field/.test(
        document.querySelector(
          `[id="${editor.view.dom.getAttribute('aria-describedby')?.split(' ').at(-1) ?? ''}"]`,
        )?.textContent ?? '',
      );

    // From a field's question or hint, the new field goes below that field.
    for (const [caret, adds] of [
      [caretIn('Intro', 2), true],
      [caretIn('How old?', 3), true],
      [caretIn('In years', 2), true],
      [caretIn('One', 1), false],
    ] as const) {
      caret(editor);
      expect({ named: named(), described: described() }).toEqual({
        named: adds,
        described: adds,
      });
    }
  });

  it('lifts a line out of a list, and makes a heading a paragraph, without taking it out of a conditional section', async () => {
    const listInCase = doc(
      conditionalSection(
        { kind: 'conditions' },
        sectionCase('if', {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [paragraph(text('One'))] }],
        }),
      ),
      paragraph(text('End')),
    );
    const view = renderSections({
      value: listInCase,
      toolbarOptions: { headings: true, lists: true },
    });
    const editor = await view.editor();

    caretIn('One', 1)(editor);
    act(() => {
      editor.chain().focus().setHeading({ level: 2 }).run();
    });
    const heading = {
      type: 'heading',
      attrs: { level: 2 },
      content: [text('One')],
    };
    expect(json(editor)).toEqual(
      doc(
        conditionalSection({ kind: 'conditions' }, sectionCase('if', heading)),
        paragraph(text('End')),
      ),
    );

    act(() => {
      editor.chain().focus().toggleBulletList().run();
    });
    expect(json(editor)).toEqual(listInCase);
  });
});
