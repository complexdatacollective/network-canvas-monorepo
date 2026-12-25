import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Editor, type TiptapEditorHTMLElement } from '@tiptap/core';
import type { JSONContent } from '@tiptap/react';
import { createRef, useState, useSyncExternalStore } from 'react';
import { vi } from 'vitest';

import { inlineValuesFor } from '../../../testing/inlineValues';
import { withSafeTypingIntoRichText } from '../../../testing/withSafeTypingIntoRichText';
import type { RichTextCommands } from '../richText/insertTools';
import RichTextEditorField, {
  type RichTextConditionalSections,
  type RichTextVersionsActivate,
  type RichTextVersionsHandle,
  type RichTextVersionsSettings,
  RichTextVersionField,
} from '../RichTextEditor';
import { doc, paragraph, text, value } from './sectionEditor';

const hasEditor = (element: HTMLElement): element is TiptapEditorHTMLElement =>
  'editor' in element && element.editor instanceof Editor;

const editorOf = (element: HTMLElement): Editor => {
  if (!hasEditor(element) || element.editor === undefined) {
    throw new Error('not a rich text editor');
  }
  return element.editor;
};

export const META = { logic: 'condition', condition: 'c1' };

/** Conditional text as the value holds it: "Are you / Is {name} / Is this person". */
export const logic = (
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
    label: 'Conditional text',
    meta: META,
    versions: versions.map(({ key, content }) => ({
      key,
      label: key,
      content,
    })),
  },
});

export const LIVING = doc(paragraph(logic(), text(' living or deceased?')));

/** The `versions` element the field reports, wherever it is in the line. */
export const versionsIn = (reported: JSONContent | undefined) =>
  reported?.content?.[0]?.content?.find((node) => node.type === 'versions');

type Opened = Readonly<{
  meta: unknown;
  element: HTMLElement;
  position: number;
  handle: RichTextVersionsHandle;
}>;

/** What the settings that `Host` gives are called. */
export const SETTINGS = { name: 'Conditional text settings' };

type Close = Readonly<{
  handle: RichTextVersionsHandle;
  change: Parameters<RichTextVersionsSettings['onClose']>[0];
}>;

/** The settings that `Host` gives for one element. */
function Settings({ handle }: { handle: RichTextVersionsHandle }) {
  const attributes = useSyncExternalStore(handle.subscribe, handle.attributes);
  return (
    <>
      {attributes?.versions.map((version) => (
        <RichTextVersionField
          key={version.key}
          versions={handle}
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
      <button type="button" onClick={() => handle.remove()}>
        Delete logic
      </button>
      {/* As a consumer takes back logic just put in: what it wrapped
              goes back in its place. */}
      <button
        type="button"
        onClick={() =>
          handle.takeBack(handle.attributes()?.versions[0]?.content ?? [])
        }
      >
        Take back logic
      </button>
      <button
        type="button"
        onClick={() =>
          handle.update({
            // Named without their content, which is kept by key.
            versions: [
              ...(handle.attributes()?.versions ?? []).map(
                ({ key, label }) => ({ key, label }),
              ),
              { key: 'extra', label: 'extra' },
            ],
          })
        }
      >
        Add else if
      </button>
    </>
  );
}

/**
 * A field (of one line, unless `multiLine`) that contains conditional text, and
 * gives its settings: a Show field for each version, with a one-value
 * Attribute tool. Those of logic inside a version of it stay open with it.
 */
function Host({
  initial,
  onChange,
  onActivate,
  commandsRef,
  changeMode = 'input',
  multiLine = false,
  conditionalSections,
  onClose,
  closesOnOutsidePress,
}: {
  initial: JSONContent;
  onChange: (value: JSONContent | undefined) => void;
  onActivate?: (opened: Opened) => void;
  commandsRef?: React.Ref<RichTextCommands>;
  changeMode?: 'input' | 'blur';
  multiLine?: boolean;
  conditionalSections?: RichTextConditionalSections;
  onClose?: (closed: Close) => void;
  closesOnOutsidePress?: () => boolean;
}) {
  const [current, setCurrent] = useState<JSONContent | undefined>(initial);
  const [open, setOpen] = useState<readonly RichTextVersionsHandle[]>([]);
  const activate: RichTextVersionsActivate = (
    meta,
    element,
    position,
    handle,
  ) => {
    onActivate?.({ meta, element, position, handle });
    setOpen((opened) => [
      ...opened.filter((each) => handle.isInside(each)),
      handle,
    ]);
  };
  return (
    <RichTextEditorField
      id="question"
      name="question"
      aria-label="Question"
      singleLine={!multiLine}
      {...(conditionalSections !== undefined && { conditionalSections })}
      changeMode={changeMode}
      inlineValues={inlineValuesFor({ name: 'Name' })}
      versions={{
        onActivate: activate,
        settings: open.map((handle) => ({
          handle,
          name: SETTINGS.name,
          onClose: (change) => {
            onClose?.({ handle, change });
            setOpen((opened) =>
              opened.filter(
                (each) => each !== handle && !each.isInside(handle),
              ),
            );
          },
          ...(closesOnOutsidePress !== undefined && { closesOnOutsidePress }),
          children: <Settings handle={handle} />,
        })),
        caseLabel: (_meta, key) =>
          key === 'named' ? 'If the name is known' : undefined,
      }}
      commandsRef={commandsRef}
      value={current}
      onChange={(next) => {
        setCurrent(next);
        onChange(next);
      }}
    />
  );
}

export const renderHost = (
  initial: JSONContent = LIVING,
  props: Partial<Parameters<typeof Host>[0]> = {},
) => {
  const onChange = vi.fn<(value: JSONContent | undefined) => void>();
  const onActivate = vi.fn<(opened: Opened) => void>();
  const onClose = vi.fn<(closed: Close) => void>();
  const commandsRef = createRef<RichTextCommands>();
  const user = withSafeTypingIntoRichText(userEvent.setup());
  render(
    <>
      <Host
        initial={initial}
        onChange={onChange}
        onActivate={onActivate}
        onClose={onClose}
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
    onClose,
    textbox,
    editor: async () => editorOf(await textbox()),
    commands: () => {
      if (commandsRef.current === null) throw new Error('no commands');
      return commandsRef.current;
    },
    pill: () =>
      screen.findByRole('button', {
        name: 'Conditional text: Are you / Is Name / Is this person',
      }),
  };
};
