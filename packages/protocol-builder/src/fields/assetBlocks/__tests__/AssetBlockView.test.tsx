import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import RichTextEditorField, {
  type RichTextAssetBlockAttributes,
  type RichTextAssetBlockKind,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { assetBlockAttributes } from '@codaco/fresco-ui/testing/assetBlock';
import { withMod } from '@codaco/fresco-ui/testing/modKey';

import { selectBlock } from '../../../testing/selectBlock.ts';
import { messages } from '../assetBlockMessages.ts';
import { createAssetBlockView } from '../AssetBlockView.tsx';

type Known = { kind: RichTextAssetBlockKind; name: string } | undefined;

const attributes = assetBlockAttributes;

const IMAGE_DESCRIPTION_HINT =
  'This is read aloud to participants who use screen reader technology. Leave it blank if the image is decorative.';

/**
 * A stand-in for the resource picker: a field's control that says which file
 * it holds, and answers with another, or with none.
 */
const FileField = ({
  id,
  kind,
  value,
  onChange,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: CreateFormFieldProps<string, 'div', { kind: RichTextAssetBlockKind }>) => (
  <div
    role="group"
    id={id}
    aria-labelledby={labelledBy}
    aria-describedby={describedBy}
    data-kind={kind}
    data-value={value}
  >
    <button type="button" onClick={() => onChange?.('a2')}>
      Choose another
    </button>
    <button type="button" onClick={() => onChange?.(value)}>
      Choose the same
    </button>
    <button type="button" onClick={() => onChange?.(undefined)}>
      Let it go
    </button>
    {/* The picker's card plays a video file with the player's controls. */}
    {kind === 'video' && (
      // oxlint-disable-next-line jsx-a11y/media-has-caption -- a stand-in with no file
      <video data-testid="file-field-video" controls />
    )}
  </div>
);

const SETTINGS_NAMES = {
  image: 'Image settings',
  audio: 'Audio settings',
  video: 'Video settings',
} as const;

const settingsButton = (kind: RichTextAssetBlockKind = 'image') =>
  screen.queryByRole('button', { name: SETTINGS_NAMES[kind] });

type Content = Readonly<{ type: string; attrs?: unknown; content?: unknown }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The attributes of each block in a document the field said it holds. */
const blocksIn = (document: unknown): Record<string, unknown>[] => {
  const content =
    isRecord(document) && Array.isArray(document.content)
      ? document.content
      : [];
  return content.flatMap((node: unknown) =>
    isRecord(node) && node.type === 'assetBlock' && isRecord(node.attrs)
      ? [node.attrs]
      : [],
  );
};

/**
 * Draws a field labelled "Content" whose text holds one block, drawn by the
 * stage editors' view (`createAssetBlockView`), between two paragraphs. The
 * block is selected, as Escape from its text selects it, so that it shows
 * its tab, and its settings are opened from their button where it is shown.
 */
const setup = async ({
  kind = 'image',
  known,
  textDirection,
  withFileField = false,
  openSettings = true,
  select = true,
  editable = true,
  attributes: changes = {},
}: {
  kind?: RichTextAssetBlockKind;
  /** Whether to open the settings from their button, where it is shown. */
  openSettings?: boolean;
  /** Whether to select the block. */
  select?: boolean;
  /** Whether the field can be changed. */
  editable?: boolean;
  /** The direction of the text the block sits in, where it states one. */
  textDirection?: 'ltr' | 'rtl';
  /** `null`: the protocol holds no such file. */
  known?: Known | null;
  /** Whether the page offers a way to replace a block's file. */
  withFileField?: boolean;
  attributes?: Partial<RichTextAssetBlockAttributes>;
} = {}) => {
  const found: Known =
    known === undefined
      ? { kind, name: 'Harbour photo' }
      : (known ?? undefined);
  const View = createAssetBlockView({
    useAsset: () => found,
    Preview: ({ kind: previewKind, name, className }) => (
      <div
        data-testid="preview"
        data-kind={previewKind}
        data-name={name}
        className={className}
      />
    ),
    ...(withFileField && { FileField }),
  });
  const onChange = vi.fn<(value: unknown) => void>();
  const user = userEvent.setup();
  const value = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Before' }] },
      { type: 'assetBlock', attrs: attributes(changes) },
      { type: 'paragraph', content: [{ type: 'text', text: 'After' }] },
    ],
  } satisfies Content;
  render(
    <div dir={textDirection}>
      <RichTextEditorField
        id="content"
        name="content"
        aria-label="Content"
        changeMode="input"
        value={value}
        onChange={onChange}
        readOnly={!editable}
        assetBlocks={{ View }}
      />
    </div>,
  );
  const editor = await screen.findByRole('textbox', { name: 'Content' });
  if (select) await selectBlock(editor, 'assetBlock', 0, { focus: editable });
  if (openSettings && select && editable && found !== undefined) {
    await user.click(
      await screen.findByRole('button', { name: SETTINGS_NAMES[found.kind] }),
    );
    await screen.findByRole('group', { name: SETTINGS_NAMES[found.kind] });
  }
  return {
    user,
    editor,
    onChange,
    /** The blocks in the last document that the field said it holds. */
    blocks: () => blocksIn(onChange.mock.lastCall?.[0]),
  };
};

const description = () =>
  screen.queryByRole('textbox', { name: /Description/ });
// In the block's tab, named for what it deletes ("Delete image"), or
// "Delete block" for a file that the page cannot show.
const deleteButton = () =>
  screen.queryByRole('button', {
    name: /^Delete (image|audio|video|block)$/,
  });
const fileField = (name: string) => screen.queryByRole('group', { name });

describe('the settings button of a block', () => {
  it('is not shown while the block is not selected', async () => {
    await setup({ select: false, openSettings: false });
    expect(settingsButton()).toBeNull();
    // The file itself is still drawn.
    expect(screen.getByTestId('preview')).toBeInTheDocument();
  });

  it('is not shown over a block in a field that cannot be edited', async () => {
    await setup({ editable: false, openSettings: false });
    expect(settingsButton()).toBeNull();
    expect(screen.getByTestId('preview')).toBeInTheDocument();
  });

  it('is the action of the block’s tab, which Enter on the selected block presses', async () => {
    await setup({ openSettings: false });
    const button = settingsButton();
    expect(button).toHaveAttribute('data-block-action');
    expect(button?.closest('[data-block-tab]')).not.toBeNull();
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('the delete button of a block', () => {
  it.each([
    ['image', 'Delete image'],
    ['audio', 'Delete audio'],
    ['video', 'Delete video'],
  ] as const)(
    'stands in the tab of the %s, after its settings button, named for what it deletes',
    async (kind, name) => {
      await setup({ kind, openSettings: false });
      const tab = settingsButton(kind)?.closest('[data-block-tab]');
      expect(
        [...(tab?.querySelectorAll('button') ?? [])].map((button) =>
          button.getAttribute('aria-label'),
        ),
      ).toEqual([SETTINGS_NAMES[kind], name]);
      // Enter on the selected block opens the settings, not this.
      expect(deleteButton()).not.toHaveAttribute('data-block-action');
    },
  );

  it('deletes the block, and nothing else, as one step that Undo takes back', async () => {
    const { user, blocks, editor } = await setup({ openSettings: false });
    await user.click(screen.getByRole('button', { name: 'Delete image' }));
    await waitFor(() => expect(blocks()).toEqual([]));
    expect(editor).toHaveTextContent('BeforeAfter');
    // Focus went back to the text, where one Undo puts the block back.
    await waitFor(() => expect(editor).toHaveFocus());
    await user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(blocks()).toEqual([assetBlockAttributes({ assetId: 'a1' })]),
    );
    expect(editor).toHaveTextContent('BeforeAfter');
  });
});

describe('the settings of a block', () => {
  it('are not open until their button is pressed, however the block is selected', async () => {
    await setup({ openSettings: false });
    expect(description()).toBeNull();
    expect(screen.queryByRole('group', { name: 'Image settings' })).toBeNull();
  });

  it('do not delete the block: its tab does', async () => {
    await setup();
    expect(
      screen.getByRole('group', { name: 'Image settings' }),
    ).not.toContainElement(deleteButton());
    expect(deleteButton()?.closest('[data-block-tab]')).not.toBeNull();
  });

  it('open from their button, which says so, with the keyboard in their first control', async () => {
    await setup();
    const settings = screen.getByRole('group', { name: 'Image settings' });
    expect(settings).toContainElement(description());
    expect(settingsButton()).toHaveAttribute('aria-expanded', 'true');
    expect(settingsButton()).toHaveAttribute('aria-controls', settings.id);
    await waitFor(() => expect(description()).toHaveFocus());
  });

  it.each([
    ['image', 'Image settings'],
    ['audio', 'Audio settings'],
    ['video', 'Video settings'],
  ] as const)(
    'stand in the block, under its file, named for the %s',
    async (kind, name) => {
      const { editor } = await setup({ kind });
      const settings = screen.getByRole('group', { name });
      expect(editor).toContainElement(settings);
      expect(
        screen.getByTestId('preview').compareDocumentPosition(settings) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );

  it('close as the selection leaves the block, and stay closed when it is selected again', async () => {
    const { editor } = await setup();
    const editorApi: unknown = Reflect.get(editor, 'editor');
    if (!isRecord(editorApi) || !isRecord(editorApi.commands)) {
      throw new Error('No editor');
    }
    const { commands } = editorApi;
    const setTextSelection = commands.setTextSelection;
    if (typeof setTextSelection !== 'function') throw new Error('No command');
    // The caret at the start of the first paragraph, as a click there puts
    // it.
    await waitFor(() => {
      Reflect.apply(setTextSelection, commands, [1]);
      expect(
        screen.queryByRole('group', { name: 'Image settings' }),
      ).toBeNull();
    });
    await selectBlock(editor, 'assetBlock');
    expect(screen.queryByRole('group', { name: 'Image settings' })).toBeNull();
  });

  describe('for an image', () => {
    it('offers a description, and no size, alignment or playback', async () => {
      await setup({ kind: 'image', attributes: { size: 'small' } });
      expect(description()).toHaveAccessibleName('Description');
      // Shown, as a form's fields are, and not only read out.
      expect(screen.getByText(IMAGE_DESCRIPTION_HINT)).not.toHaveClass(
        'sr-only',
      );
      expect(description()).toHaveAccessibleDescription(IMAGE_DESCRIPTION_HINT);
      // Its size is set by dragging its corner; where it sits is not
      // something Markdown can say.
      expect(screen.queryByRole('group', { name: 'Display size' })).toBeNull();
      expect(screen.queryByRole('group', { name: 'Alignment' })).toBeNull();
      expect(screen.queryByRole('switch')).toBeNull();
    });
  });

  describe('for a video', () => {
    it('offers both playback settings, and no size or alignment', async () => {
      await setup({ kind: 'video' });
      expect(
        screen.getByRole('switch', { name: 'Start playing automatically' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('switch', { name: 'Repeat when it ends' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Display size' })).toBeNull();
      expect(screen.queryByRole('group', { name: 'Alignment' })).toBeNull();
    });
  });

  describe('for audio', () => {
    it('offers both playback settings, and no size or alignment', async () => {
      await setup({ kind: 'audio' });
      expect(
        screen.getByRole('switch', { name: 'Start playing automatically' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Display size' })).toBeNull();
      expect(screen.queryByRole('group', { name: 'Alignment' })).toBeNull();
    });
  });

  describe('changing them', () => {
    it('changes the description as it is typed, and nothing else', async () => {
      const { user, blocks } = await setup();
      await user.type(description() as HTMLElement, 'A');
      await waitFor(() =>
        expect(blocks()).toEqual([attributes({ description: 'A' })]),
      );
    });

    it('changes autoplay and loop', async () => {
      const { user, blocks } = await setup({ kind: 'video' });
      await user.click(
        screen.getByRole('switch', { name: 'Start playing automatically' }),
      );
      await waitFor(() =>
        expect(blocks()).toEqual([attributes({ autoplay: false })]),
      );
      await user.click(
        screen.getByRole('switch', { name: 'Repeat when it ends' }),
      );
      await waitFor(() =>
        expect(blocks()).toEqual([
          attributes({ autoplay: false, loop: false }),
        ]),
      );
    });

    it('shows the current playback settings', async () => {
      await setup({
        kind: 'audio',
        attributes: { autoplay: false, loop: true },
      });
      expect(
        screen.getByRole('switch', { name: 'Start playing automatically' }),
      ).not.toBeChecked();
      expect(
        screen.getByRole('switch', { name: 'Repeat when it ends' }),
      ).toBeChecked();
    });

    it('offers the file as a field of its own, named for its kind', async () => {
      await setup({ kind: 'video', withFileField: true });
      const field = fileField('Video');
      expect(field).toHaveAttribute('data-kind', 'video');
      expect(field).toHaveAttribute('data-value', 'a1');
      expect(
        screen.getByRole('group', { name: 'Video settings' }),
      ).toContainElement(field);
    });

    it('replaces the file with the one chosen, and goes back to the block', async () => {
      const { user, blocks, editor } = await setup({ withFileField: true });
      await user.click(screen.getByRole('button', { name: 'Choose another' }));
      // Only the file: the block's other settings are its own.
      await waitFor(() =>
        expect(blocks()).toEqual([attributes({ assetId: 'a2' })]),
      );
      await waitFor(() => expect(editor).toHaveFocus());
    });

    it('changes nothing when the same file is chosen again', async () => {
      const { user, onChange, editor } = await setup({ withFileField: true });
      await user.click(screen.getByRole('button', { name: 'Choose the same' }));
      await waitFor(() => expect(editor).toHaveFocus());
      expect(onChange).not.toHaveBeenCalled();
    });

    it('deletes the block when its file is let go', async () => {
      const { user, blocks } = await setup({ withFileField: true });
      await user.click(screen.getByRole('button', { name: 'Let it go' }));
      await waitFor(() => expect(blocks()).toEqual([]));
    });

    // React passes a click in the settings through the block. A click on a
    // video in them is not one on the block's video, and still plays or
    // pauses it.
    it('leave a click on a video in them to that video', async () => {
      await setup({ kind: 'video', withFileField: true });
      const video = screen.getByTestId('file-field-video');
      // Above the player's controls along the bottom of the video.
      expect(fireEvent.click(video, { clientY: -100 })).toBe(true);
    });

    it('offers no way to replace the file where the page has none', async () => {
      await setup();
      expect(fileField('Image')).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Change the image' }),
      ).toBeNull();
    });

    it('close on Escape from a control, and give focus back to their button', async () => {
      const { user } = await setup();
      await waitFor(() => expect(description()).toHaveFocus());
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(
          screen.queryByRole('group', { name: 'Image settings' }),
        ).toBeNull(),
      );
      expect(settingsButton()).toHaveFocus();
      expect(settingsButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('stay open on another key', async () => {
      const { user } = await setup();
      await waitFor(() => expect(description()).toHaveFocus());
      await user.keyboard('x{Enter}');
      expect(
        screen.getByRole('group', { name: 'Image settings' }),
      ).toBeInTheDocument();
    });
  });
});

describe('the drawing of a block', () => {
  it('names the file by its description, or by its own name without one', async () => {
    await setup({
      select: false,
      attributes: { description: 'The harbour at dawn' },
    });
    expect(await screen.findByTestId('preview')).toHaveAttribute(
      'data-name',
      'The harbour at dawn',
    );
  });

  it('falls back to the file’s name when the description is blank', async () => {
    await setup({ select: false, attributes: { description: '   ' } });
    expect(await screen.findByTestId('preview')).toHaveAttribute(
      'data-name',
      'Harbour photo',
    );
  });

  it('holds an image to the height its size names', async () => {
    await setup({ select: false, attributes: { size: 'small' } });
    expect(await screen.findByTestId('preview')).toHaveClass('max-h-48');
  });

  it('says so when the file is not in the protocol or cannot be shown', async () => {
    await setup({
      known: null,
      select: false,
      attributes: { assetId: 'gone' },
    });
    expect(
      screen.getByText(messages.unusable.defaultMessage),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('preview')).toBeNull();
  });

  it('offers only removal for a file it cannot show', async () => {
    await setup({ known: null });
    expect(description()).toBeNull();
    const tab = deleteButton()?.closest('[data-block-tab]');
    expect(
      within(tab as HTMLElement)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Delete block']);
  });
});

describe('the description', () => {
  it('is typed in the direction of the text, whatever the interface’s', async () => {
    await setup({ textDirection: 'rtl' });
    expect(description()).toHaveAttribute('dir', 'rtl');
  });
});
