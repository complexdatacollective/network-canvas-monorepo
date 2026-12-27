import { fireEvent, render, screen } from '@testing-library/react';
import { Editor, type TiptapEditorHTMLElement } from '@tiptap/core';
import type { JSONContent } from '@tiptap/react';
import {
  type ComponentProps,
  createContext,
  createRef,
  useContext,
} from 'react';
import { vi } from 'vitest';

import { inlineValuesFor } from '../../../testing/inlineValues';
import type { RichTextAssetBlockViewProps } from '../richText/assetBlockNode';
import { BlockDeleteButton } from '../richText/blockButtons';
import { blockActionProps, BlockTab } from '../richText/blockFrames';
import type {
  RichTextConditionalSections,
  RichTextConditionalSectionViewProps,
  RichTextConditionalSectionCaseLabelProps,
  RichTextConditionalSectionCaseSettingsProps,
} from '../richText/conditionalSectionNode';
import { ConditionalSectionSettingsRow } from '../richText/conditionalSectionSettings';
import type {
  RichTextFieldBlocks,
  RichTextFieldBlockViewProps,
} from '../richText/fieldBlockNode';
import type {
  RichTextCommands,
  RichTextInsertState,
} from '../richText/insertTools';
import RichTextEditorField from '../RichTextEditor';

type FieldProps = ComponentProps<typeof RichTextEditorField>;

export const text = (words: string): JSONContent => ({
  type: 'text',
  text: words,
});

export const paragraph = (...content: JSONContent[]): JSONContent =>
  content.length === 0 ? { type: 'paragraph' } : { type: 'paragraph', content };

export const doc = (...content: JSONContent[]): JSONContent => ({
  type: 'doc',
  content,
});

/** A field block as the value holds it. */
export const field = (
  fieldId: string,
  variable: string,
  label = '',
  hint = '',
): JSONContent => ({
  type: 'fieldBlock',
  attrs: {
    fieldId,
    variable,
    showValidationHints: false,
    inline: false,
    component: '',
  },
  content: [
    label === ''
      ? { type: 'fieldLabel' }
      : { type: 'fieldLabel', content: [text(label)] },
    hint === ''
      ? { type: 'fieldHint' }
      : { type: 'fieldHint', content: [text(hint)] },
  ],
});

export const sectionCase = (
  key: string,
  ...content: JSONContent[]
): JSONContent => ({
  type: 'conditionalSectionCase',
  attrs: { key, meta: null },
  content: content.length === 0 ? [paragraph()] : content,
});

export const conditionalSection = (meta: unknown, ...cases: JSONContent[]) => ({
  type: 'conditionalSection',
  attrs: { meta },
  content: cases,
});

export const value = (id: string): JSONContent => ({
  type: 'inlineValue',
  attrs: { id },
});

/** What a field's settings button opens, told which field. */
const OpenSettings = createContext<(fieldId: string) => void>(() => undefined);

function FieldView({
  attributes,
  content,
  selected,
  empty,
  remove,
}: RichTextFieldBlockViewProps) {
  const openSettings = useContext(OpenSettings);
  return (
    <div
      data-testid={`field-${attributes.fieldId}`}
      data-view-selected={String(selected)}
      data-view-empty={String(empty)}
    >
      {/* The field's tab, on the top edge of its box, as a form editor's
          field draws it: the attribute, the settings button, then the
          delete button, drawn while the field shows its chrome. */}
      <BlockTab place="top-edge">
        <span>{attributes.variable}</span>
        <button
          type="button"
          {...blockActionProps}
          onClick={() => openSettings(attributes.fieldId)}
        >
          Field settings
        </button>
        <BlockDeleteButton name="Delete field" onClick={() => remove()} />
      </BlockTab>
      {content}
      <div data-testid="control">Answer here</div>
      {/* What a consumer's control that removes the field calls. */}
      <button
        type="button"
        hidden
        data-testid={`remove-${attributes.fieldId}`}
        {...blockActionProps}
        onClick={() => remove()}
      />
    </div>
  );
}

function LogicView({
  content,
  meta,
  open,
  fieldScope,
  casesWithContent,
  takeBack,
}: RichTextConditionalSectionViewProps) {
  return (
    <div
      data-testid="logic"
      data-meta={JSON.stringify(meta)}
      data-field-scope={JSON.stringify(fieldScope())}
      data-cases-with-content={JSON.stringify(casesWithContent())}
    >
      {open && (
        <ConditionalSectionSettingsRow place="start" name="Section settings">
          <button type="button">Cases depend on</button>
        </ConditionalSectionSettingsRow>
      )}
      {content}
      {/* What a consumer's control that takes back a block just put in calls. */}
      <button
        type="button"
        hidden
        data-testid="take-back-logic"
        {...blockActionProps}
        onClick={() => takeBack()}
      />
    </div>
  );
}

function AssetView({ attributes }: RichTextAssetBlockViewProps) {
  return <div data-testid="asset">{attributes.assetId}</div>;
}

function CaseLabel({
  sectionCase: { key },
}: RichTextConditionalSectionCaseLabelProps) {
  return <span data-testid="case-label">{key}</span>;
}

function CaseSettings({
  sectionCase: { key },
}: RichTextConditionalSectionCaseSettingsProps) {
  return (
    <ConditionalSectionSettingsRow place="case" name="Case settings">
      <button type="button">Rules of {key}</button>
    </ConditionalSectionSettingsRow>
  );
}

const hasEditor = (element: HTMLElement): element is TiptapEditorHTMLElement =>
  'editor' in element && element.editor instanceof Editor;

/** The TipTap editor behind an editor's text box. */
export const editorOf = (element: HTMLElement): Editor => {
  if (!hasEditor(element) || element.editor === undefined) {
    throw new Error('not a rich text editor');
  }
  return element.editor;
};

/**
 * A multi-line field labelled "Content" that holds fields, conditional sections and
 * inline values, saying every change as it is made. New fields are numbered
 * `new-1`, `new-2`…
 */
export const renderSections = ({
  fieldBlocks: fieldBlocksProp,
  conditionalSections: conditionalSectionsProp,
  ...props
}: Omit<Partial<FieldProps>, 'fieldBlocks' | 'conditionalSections'> & {
  fieldBlocks?: Partial<RichTextFieldBlocks> | null;
  conditionalSections?: Partial<RichTextConditionalSections> | null;
} = {}) => {
  const onChange = vi.fn<(value: JSONContent | undefined) => void>();
  const onInsert = vi.fn<RichTextFieldBlocks['onInsert']>();
  // Told when a field's settings button is pressed, as Enter on a selected
  // field presses it.
  const onActivate = vi.fn<(fieldId: string) => void>();
  let created = 0;
  let insert: RichTextInsertState | undefined;
  const commandsRef = createRef<RichTextCommands>();
  const fieldBlocks: RichTextFieldBlocks | undefined =
    fieldBlocksProp === null
      ? undefined
      : {
          View: FieldView,
          createId: () => {
            created += 1;
            return `new-${created}`;
          },
          onInsert,
          labelPlaceholder: 'Type the question',
          hintPlaceholder: 'Add a hint (optional)',
          ...fieldBlocksProp,
        };
  const conditionalSections: RichTextConditionalSections | undefined =
    conditionalSectionsProp === null
      ? undefined
      : {
          View: LogicView,
          CaseLabel,
          CaseSettings,
          emptyCaseText: 'Nothing is shown.',
          ...conditionalSectionsProp,
        };
  const element = (changed: Partial<FieldProps> = {}) => (
    <OpenSettings value={onActivate}>
      <RichTextEditorField
        id="content"
        name="content"
        aria-label="Content"
        changeMode="input"
        emojiMenu={false}
        value={doc(paragraph(text('Hello')))}
        onChange={onChange}
        inlineValues={inlineValuesFor({ name: 'Name', age: 'Age' })}
        fieldBlocks={fieldBlocks}
        conditionalSections={conditionalSections}
        assetBlocks={{ View: AssetView }}
        insertTools={{
          items: () => [],
          list: (given) => {
            insert = given;
            return null;
          },
        }}
        commandsRef={commandsRef}
        {...props}
        {...changed}
      />
    </OpenSettings>
  );
  const { rerender } = render(element());
  const textbox = () => screen.findByRole('textbox', { name: 'Content' });
  return {
    onChange,
    onInsert,
    onActivate,
    textbox,
    editor: async () => editorOf(await textbox()),
    /** What the insert tools were last drawn with. */
    insert: () => {
      if (insert === undefined) throw new Error('no insert tools drawn');
      return insert;
    },
    /** The field's commands (`commandsRef`). */
    commands: () => {
      if (commandsRef.current === null) throw new Error('no commands given');
      return commandsRef.current;
    },
    change: (changed: Partial<FieldProps>) => rerender(element(changed)),
  };
};

/** Presses a key in the editor, as ProseMirror hears it. */
export const press = (
  editor: Editor,
  key: string,
  modifiers: Readonly<{
    shift?: boolean;
    mod?: boolean;
  }> = {},
) => {
  fireEvent.keyDown(editor.view.dom, {
    key,
    shiftKey: modifiers.shift ?? false,
    // `Mod` is Control in jsdom, as `navigator.platform` is empty.
    ctrlKey: modifiers.mod ?? false,
  });
};

/** The document as JSON, without the attributes ProseMirror adds. */
export const json = (editor: Editor): JSONContent => editor.getJSON();

/**
 * Pastes `html` (and `plain`, its plain text) at the editor's selection, as
 * the browser's paste event delivers it. jsdom implements no `DataTransfer`,
 * and the handler only ever asks one for the flavours it was given.
 */
export const paste = (editor: Editor, html: string, plain = '') => {
  const data: Record<string, string> = {
    'text/html': html,
    'text/plain': plain,
  };
  fireEvent.paste(editor.view.dom, {
    clipboardData: {
      getData: (type: string) => data[type] ?? '',
      types: Object.keys(data),
      files: [],
      items: [],
    },
  });
};

/** The whole document as the editor would put it on the clipboard. */
export const copyAll = (editor: Editor): string => {
  const { dom } = editor.view.serializeForClipboard(
    editor.state.doc.slice(0, editor.state.doc.content.size),
  );
  return dom.innerHTML;
};
