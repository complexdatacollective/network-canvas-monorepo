import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import RichTextEditorField from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { lineBreaksAsSpaces } from '@codaco/shared-consts';

import { PLAIN_TEXT_TOOLBAR } from '../localization/textShape.ts';
import { useMessageDocument } from '../localization/useMessageDocument.ts';
import type { RichTextContent } from '../markdown/markdownAdapter.ts';

type PlainTextFieldProps = CreateFormFieldProps<
  string,
  'div',
  {
    // As `RichTextField`'s: this field only ever renders where they are given.
    'id': string;
    'name': string;
    'aria-describedby': string;
    'autoFocus'?: boolean;
    /**
     * Holds the text to one line: Enter does nothing, and a line break that
     * is pasted becomes a space. For a localized field, take it from the
     * field's declaration (`textFieldPropsFor`).
     */
    'singleLine'?: boolean;
    /**
     * The text that the editor's history starts from, for an editor that
     * opens on a change that is not saved yet: the first Undo puts it back
     * (see the rich text editor's `historyStart`).
     */
    'historyStart'?: string;
  }
>;

/** Each line of `text` as a paragraph of its own. */
const plainTextDocument = (text: string): RichTextContent => ({
  type: 'doc',
  content: text
    .split('\n')
    .map((line) =>
      line === ''
        ? { type: 'paragraph' }
        : { type: 'paragraph', content: [{ type: 'text', text: line }] },
    ),
});

const lineOf = (node: RichTextContent): string => {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  return (node.content ?? []).map(lineOf).join('');
};

/**
 * The words of `document`, each paragraph a line of its own; one line, with
 * each line break a space, where the text is held to one line.
 */
const plainTextOf = (
  document: RichTextContent,
  singleLine: boolean,
): string => {
  const text = (document.content ?? []).map(lineOf).join('\n');
  return singleLine ? lineBreaksAsSpaces(text) : text;
};

/**
 * Text that is plain words, with no formatting at all, in the rich text
 * editor: its toolbar offers only undo and redo (`PLAIN_TEXT_TOOLBAR`, with
 * no emoji), and typing `:` suggests nothing. The value is the words as they
 * are typed: nothing in them is read as markdown or as a message.
 */
const PlainTextField = ({
  value,
  onChange,
  singleLine = false,
  historyStart,
  ...props
}: PlainTextFieldProps) => {
  const editorDocument = useMessageDocument({
    text: typeof value === 'string' ? value : '',
    openKey: String(singleLine),
    open: plainTextDocument,
    write: (document) => plainTextOf(document, singleLine),
    onWrite: (written) => onChange?.(written ?? ''),
    historyStart,
  });

  return (
    <RichTextEditorField
      {...props}
      singleLine={singleLine}
      changeMode="input"
      toolbarOptions={PLAIN_TEXT_TOOLBAR}
      emojiMenu={false}
      {...(editorDocument.historyStart !== undefined && {
        historyStart: editorDocument.historyStart,
      })}
      value={editorDocument.content}
      onChange={editorDocument.onDocumentChange}
    />
  );
};

export default PlainTextField;
