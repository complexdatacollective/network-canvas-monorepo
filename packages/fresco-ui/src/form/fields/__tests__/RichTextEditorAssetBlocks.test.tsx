import { act, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { assetBlockAttributes } from '../../../testing/assetBlock';
import { withMod } from '../../../testing/modKey';
import {
  assetBlockControlsProps,
  assetBlockFileProps,
  type RichTextAssetBlockViewProps,
} from '../richText/assetBlockNode';
import {
  BlockDeleteButton,
  BlockSettingsButton,
} from '../richText/blockButtons';
import { BlockTab } from '../richText/blockFrames';
import { BlockShelf, BlockShelfRoot } from '../richText/blockShelf';
import { block, doc, paragraph, renderField } from './richTextEditorField';

const attributesShown = (): Record<string, unknown> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the stub view writes JSON.stringify of its attributes object
  JSON.parse(screen.getByTestId('attributes').textContent ?? '{}') as Record<
    string,
    unknown
  >;

const toolbar = () => within(screen.getByRole('toolbar'));

describe('a single-line field', () => {
  it('draws no block for a block its value holds', async () => {
    const field = renderField({
      singleLine: true,
      value: doc(
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Line' }],
        },
        block({ assetId: 'a1' }),
      ),
      pick: vi.fn(() => Promise.resolve('a1')),
    });
    await field.editor();

    expect(screen.queryByTestId('view')).toBeNull();
  });
});

describe('inserting a block', () => {
  it('puts a block with default attributes at the caret, after the text typed before it', async () => {
    const pick = vi.fn(() => Promise.resolve('a1'));
    const field = renderField({ pick, value: doc(paragraph('Hello')) });
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.keyboard('!');
    await field.user.click(
      toolbar().getByRole('button', { name: 'Insert image' }),
    );

    expect(pick).toHaveBeenCalledExactlyOnceWith('image');
    await waitFor(() => {
      expect(screen.getByTestId('view')).toBeInTheDocument();
    });
    expect(attributesShown()).toEqual(assetBlockAttributes());
    const emitted = field.lastDocument();
    // The caret was after the "!" typed at the start of the line: the block
    // splits the paragraph there, and the rest of the text follows it.
    expect(emitted?.content?.[0]).toEqual(paragraph('!'));
    expect(emitted?.content?.[1]).toMatchObject({
      type: 'assetBlock',
      attrs: { assetId: 'a1' },
    });
    expect(emitted?.content?.[2]).toEqual(paragraph('Hello'));
    // And it is the block that is selected, with the keyboard in the field:
    // that is when a view shows what changes it.
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-selected',
        'true',
      );
    });
    expect(screen.getByTestId('view')).toHaveAttribute('data-active', 'true');
  });

  it('scrolls the block put in to the middle of the page', async () => {
    const pick = vi.fn(() => Promise.resolve('a1'));
    const field = renderField({ pick, value: doc(paragraph('Hello')) });
    const editor = await field.editor();
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    try {
      await field.user.click(editor);
      await field.user.click(
        toolbar().getByRole('button', { name: 'Insert image' }),
      );
      await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
      const [element] = scrolled.mock.contexts;
      expect(
        element instanceof Element &&
          element.contains(screen.getByTestId('view')),
      ).toBe(true);
      expect(element).not.toBe(editor);
      expect(scrolled.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({ block: 'center' }),
      );
    } finally {
      scrolled.mockRestore();
    }
  });

  it.each(['image', 'audio', 'video'] as const)(
    'asks the picker for %s from its own button',
    async (kind) => {
      const pick = vi.fn(() => Promise.resolve(undefined));
      const field = renderField({ pick });
      await field.editor();

      await field.user.click(
        toolbar().getByRole('button', { name: `Insert ${kind}` }),
      );

      expect(pick).toHaveBeenCalledExactlyOnceWith(kind);
    },
  );

  it('leaves a paragraph to type in after a block that would end the document', async () => {
    const field = renderField({
      pick: () => Promise.resolve('a1'),
      value: doc({ type: 'paragraph' }),
    });
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.click(
      toolbar().getByRole('button', { name: 'Insert image' }),
    );

    await waitFor(() => {
      expect(screen.getByTestId('view')).toBeInTheDocument();
    });
    const types = field.lastDocument()?.content?.map(({ type }) => type);
    expect(types).toEqual(['assetBlock', 'paragraph']);
    expect(field.lastDocument()?.content?.at(-1)).toEqual({
      type: 'paragraph',
    });
    // The block is selected there too, and not the paragraph that came with it.
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-selected',
        'true',
      );
    });
  });

  it('inserts nothing when the picker chooses nothing', async () => {
    const pick = vi.fn(() => Promise.resolve(undefined));
    const field = renderField({ pick });
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.click(
      toolbar().getByRole('button', { name: 'Insert image' }),
    );

    await waitFor(() => {
      expect(pick).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('view')).toBeNull();
    expect(field.onChange).not.toHaveBeenCalled();
  });
});

describe('a block the value holds', () => {
  it('is drawn by the consumer’s view with its attributes normalised', async () => {
    const field = renderField({
      value: doc(
        paragraph('Before'),
        block({
          assetId: 'a1',
          description: 'A map',
          size: 'enormous',
          align: 'sideways',
          autoplay: false,
        }),
        paragraph('After'),
      ),
    });
    await field.editor();

    expect(attributesShown()).toEqual(
      assetBlockAttributes({ description: 'A map', autoplay: false }),
    );
    expect(screen.getByTestId('view')).toHaveAttribute('data-editable', 'true');
  });

  it('keeps a valid size, and drops an alignment, which no block has', async () => {
    const field = renderField({
      value: doc(
        block({ assetId: 'a1', size: 'small', align: 'end', loop: false }),
        paragraph('After'),
      ),
    });
    await field.editor();

    expect(attributesShown()).toEqual(
      assetBlockAttributes({ size: 'small', loop: false }),
    );
  });

  it('changes its attributes when the view updates them, and says so', async () => {
    const field = renderField({
      value: doc(block({ assetId: 'a1' }), paragraph('After')),
    });
    await field.editor();

    await field.user.click(screen.getByRole('button', { name: 'Make large' }));

    await waitFor(() => {
      expect(attributesShown().size).toBe('large');
    });
    expect(field.lastDocument()?.content?.[0]).toMatchObject({
      type: 'assetBlock',
      attrs: { assetId: 'a1', size: 'large' },
    });
  });

  // A view may draw a player, which reads its file when it is made: given
  // another file, the view is made again rather than handed the new one.
  it('makes its view again when the file changes, and keeps it when a setting does', async () => {
    let made = 0;
    function CountedView({ attributes, update }: RichTextAssetBlockViewProps) {
      const [number] = useState(() => {
        made += 1;
        return made;
      });
      return (
        <div data-testid="counted" data-made={number}>
          {attributes.assetId}
          <div {...assetBlockControlsProps}>
            <button type="button" onClick={() => update({ size: 'small' })}>
              Make small
            </button>
            <button type="button" onClick={() => update({ assetId: 'a2' })}>
              Change file
            </button>
          </div>
        </div>
      );
    }
    const field = renderField({
      assetBlocks: { View: CountedView },
      value: doc(block({ assetId: 'a1' }), paragraph('After')),
    });
    await field.editor();
    const first = screen.getByTestId('counted').getAttribute('data-made');

    await field.user.click(screen.getByRole('button', { name: 'Make small' }));
    await waitFor(() => {
      expect(field.lastDocument()?.content?.[0]).toMatchObject({
        attrs: { size: 'small' },
      });
    });
    expect(screen.getByTestId('counted')).toHaveAttribute('data-made', first);

    await field.user.click(screen.getByRole('button', { name: 'Change file' }));
    await waitFor(() => {
      expect(screen.getByTestId('counted')).toHaveTextContent('a2');
    });
    expect(screen.getByTestId('counted')).not.toHaveAttribute(
      'data-made',
      first,
    );
  });

  it('is deleted when the view removes it, leaving the text', async () => {
    const field = renderField({
      value: doc(
        paragraph('Before'),
        block({ assetId: 'a1' }),
        paragraph('After'),
      ),
    });
    await field.editor();

    await field.user.click(
      screen.getByRole('button', { name: 'Remove block' }),
    );

    await waitFor(() => {
      expect(screen.queryByTestId('view')).toBeNull();
    });
    expect(field.lastDocument()?.content).toEqual([
      paragraph('Before'),
      paragraph('After'),
    ]);
  });

  it('returns focus to the text when the view removes it from a control', async () => {
    const field = renderField({
      value: doc(
        paragraph('Before'),
        block({ assetId: 'a1' }),
        paragraph('After'),
      ),
    });
    const editor = await field.editor();

    const remove = screen.getByRole('button', { name: 'Remove block' });
    await field.user.click(remove);
    await waitFor(() => {
      expect(screen.queryByTestId('view')).toBeNull();
    });

    expect(editor).toHaveFocus();
  });
});

describe('typing where a block is', () => {
  it('opens with the caret in the last text, not on a block that ends it', async () => {
    const field = renderField({
      autoFocus: true,
      value: doc(paragraph('Before'), block({ assetId: 'a1' })),
    });
    const editor = await field.editor();
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
    expect(screen.getByTestId('view')).toHaveAttribute(
      'data-selected',
      'false',
    );

    await field.user.keyboard('!');

    await waitFor(() => {
      expect(field.lastDocument()?.content?.[0]).toEqual(paragraph('Before!'));
    });
    expect(field.lastDocument()?.content?.[1]).toMatchObject({
      type: 'assetBlock',
      attrs: { assetId: 'a1' },
    });
  });

  it('starts a paragraph below a selected block rather than typing over it', async () => {
    // Nothing but a block, so the field can only open with it selected.
    const field = renderField({
      autoFocus: true,
      value: doc(block({ assetId: 'a1' })),
    });
    const editor = await field.editor();
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-selected',
        'true',
      );
    });

    await field.user.keyboard('Hi');

    await waitFor(() => {
      expect(field.lastDocument()?.content?.[1]).toEqual(paragraph('Hi'));
    });
    expect(field.lastDocument()?.content).toHaveLength(2);
    expect(field.lastDocument()?.content?.[0]).toMatchObject({
      type: 'assetBlock',
      attrs: { assetId: 'a1' },
    });
  });
});

describe('a block in a selection of text', () => {
  // The element the field draws around the consumer's view.
  const blockElement = () =>
    screen.getByTestId('view').closest('[data-asset-block]');

  it('is marked as selected text when a selection runs across it', async () => {
    const field = renderField({
      value: doc(
        paragraph('Before'),
        block({ assetId: 'a1' }),
        paragraph('After'),
      ),
    });
    const editor = await field.editor();
    await field.user.click(within(editor).getByText('After'));
    expect(blockElement()).not.toHaveAttribute('data-in-selected-text');

    await field.user.keyboard(withMod('a'));
    await waitFor(() => {
      expect(blockElement()).toHaveAttribute('data-in-selected-text');
    });
    // The block is part of a selection, not the selection itself.
    expect(screen.getByTestId('view')).toHaveAttribute(
      'data-selected',
      'false',
    );
  });

  it('is not marked once focus leaves the field', async () => {
    const field = renderField({
      value: doc(
        paragraph('Before'),
        block({ assetId: 'a1' }),
        paragraph('After'),
      ),
    });
    const editor = await field.editor();
    render(<button type="button">Elsewhere</button>);
    await field.user.click(within(editor).getByText('After'));
    await field.user.keyboard(withMod('a'));
    await waitFor(() => {
      expect(blockElement()).toHaveAttribute('data-in-selected-text');
    });

    await field.user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await waitFor(() => {
      expect(blockElement()).not.toHaveAttribute('data-in-selected-text');
    });
  });

  it('is outlined, not marked, when it is the selection by itself', async () => {
    // Nothing but a block, so the field can only open with it selected.
    const field = renderField({
      autoFocus: true,
      value: doc(block({ assetId: 'a1' })),
    });
    await field.editor();
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-selected',
        'true',
      );
    });
    expect(blockElement()).toHaveAttribute('data-selected');
    expect(blockElement()).not.toHaveAttribute('data-in-selected-text');
  });
});

describe('where focus is', () => {
  it('is told to the view: in the field, or out of it', async () => {
    const field = renderField({
      value: doc(block({ assetId: 'a1' }), paragraph('After')),
    });
    const editor = await field.editor();
    render(<button type="button">Elsewhere</button>);
    expect(screen.getByTestId('view')).toHaveAttribute('data-active', 'false');

    await field.user.click(within(editor).getByText('After'));
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute('data-active', 'true');
    });

    // In one of the view's own controls it is still in the field.
    await field.user.click(screen.getByRole('button', { name: 'Make large' }));
    await waitFor(() => {
      expect(attributesShown().size).toBe('large');
    });
    expect(screen.getByTestId('view')).toHaveAttribute('data-active', 'true');

    await field.user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-active',
        'false',
      );
    });
  });
});

/**
 * A view with settings, as a file's block draws them: its tab, with the
 * settings button and the button that deletes the block, and its shelf
 * under the file, with a description to type.
 */
function ViewWithShelf({
  attributes,
  update,
  remove,
  selectKeepingFocus,
}: RichTextAssetBlockViewProps) {
  const [open, setOpen] = useState(false);
  return (
    <BlockShelfRoot
      open={open}
      onOpenChange={(next) => {
        if (next) selectKeepingFocus();
        setOpen(next);
      }}
    >
      <div data-testid="view">
        <BlockTab>
          <BlockSettingsButton name="Image settings" />
          <BlockDeleteButton name="Delete image" onClick={() => remove()} />
        </BlockTab>
        <output data-testid="attributes">{JSON.stringify(attributes)}</output>
        <div data-testid="picture" {...assetBlockFileProps} />
        <BlockShelf name="Image settings">
          <label>
            Description
            <input
              value={attributes.description}
              onChange={(event) => update({ description: event.target.value })}
            />
          </label>
        </BlockShelf>
      </div>
    </BlockShelfRoot>
  );
}

describe('the settings of a block, in its shelf', () => {
  // Nothing but a block, so the field can only open with it selected: the
  // arrow keys are not something jsdom moves a caret with.
  const openOnBlock = async () => {
    const field = renderField({
      autoFocus: true,
      assetBlocks: { View: ViewWithShelf },
      value: doc(block({ assetId: 'a1', description: 'A harbour' })),
    });
    const editor = await field.editor();
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
    const button = await screen.findByRole('button', {
      name: 'Image settings',
    });
    return { field, editor, button };
  };
  const shelf = () => screen.queryByRole('group', { name: 'Image settings' });
  const description = () =>
    screen.getByRole('textbox', { name: 'Description' });

  it('are reached from the keyboard, and Escape closes them and gives focus back to their button', async () => {
    const { field, button } = await openOnBlock();
    // Selecting the block opens nothing, and leaves focus in the text.
    expect(shelf()).toBeNull();
    expect(button).not.toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await field.user.tab();
    expect(button).toHaveFocus();
    await field.user.keyboard('{Enter}');
    expect(shelf()).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', shelf()?.id);
    await waitFor(() => expect(description()).toHaveFocus());

    await field.user.keyboard('{Escape}');
    await waitFor(() => expect(shelf()).toBeNull());
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // Nothing in the text changed on the way.
    expect(field.onChange).not.toHaveBeenCalled();
  });

  it('take the keys typed in them, which the text never sees', async () => {
    const { field } = await openOnBlock();
    await field.user.keyboard('{Enter}');
    await waitFor(() => expect(description()).toHaveFocus());
    const before = attributesShown();

    // Typing changes the description, and nothing else.
    await field.user.clear(description());
    await field.user.type(description(), 'The quay');
    expect(attributesShown()).toEqual({ ...before, description: 'The quay' });
    const typed = field.lastDocument();

    // Mod-Z in the box is not the text's undo.
    await field.user.keyboard(withMod('z'));
    expect(field.lastDocument()).toEqual(typed);
    expect(attributesShown()).toEqual({ ...before, description: 'The quay' });

    // Backspace in the empty box does not delete the block.
    await field.user.clear(description());
    await field.user.keyboard('{Backspace}{Backspace}');
    expect(screen.getByTestId('picture')).toBeInTheDocument();
    expect(attributesShown()).toEqual({ ...before, description: '' });
  });
});

/**
 * A view whose tab has a control but no action, as a file that cannot be
 * shown has only its delete button.
 */
function ViewWithoutAction({ remove }: RichTextAssetBlockViewProps) {
  return (
    <div data-testid="view">
      <BlockTab>
        <BlockDeleteButton name="Delete block" onClick={() => remove()} />
      </BlockTab>
    </div>
  );
}

describe('a tab with no action', () => {
  it('takes Enter on the selected block to its first control, and starts no paragraph', async () => {
    const field = renderField({
      autoFocus: true,
      assetBlocks: { View: ViewWithoutAction },
      value: doc(block({ assetId: 'gone' })),
    });
    const editor = await field.editor();
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
    const remove = await screen.findByRole('button', { name: 'Delete block' });

    await field.user.keyboard('{Enter}');

    expect(remove).toHaveFocus();
    expect(field.onChange).not.toHaveBeenCalled();
  });
});

describe('the resize handle', () => {
  // Nothing but a block, so the field opens with it selected.
  const openOnBlock = async (attrs: Record<string, unknown> = {}) => {
    const field = renderField({
      autoFocus: true,
      value: doc(block({ assetId: 'a1', ...attrs })),
    });
    const editor = await field.editor();
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-selected',
        'true',
      );
    });
    return { field, editor };
  };

  const handle = () => screen.getByRole('slider', { name: 'Display size' });

  it('is a slider named in English, showing the size the block has', async () => {
    await openOnBlock({ size: 'medium' });

    expect(handle()).toHaveAttribute('lang', 'en');
    expect(handle()).toHaveAttribute('aria-valuetext', 'Medium');
    expect(handle()).toHaveAttribute('aria-valuenow', '1');
    expect(handle()).toHaveAttribute('aria-valuemin', '0');
    expect(handle()).toHaveAttribute('aria-valuemax', '3');
    // Inside the element that the view's frame is drawn round.
    expect(screen.getByTestId('picture')).toContainElement(handle());
  });

  it('is not shown while the block is not selected, nor in a field that cannot be edited', async () => {
    const field = renderField({
      value: doc(
        paragraph('Before'),
        block({ assetId: 'a1' }),
        paragraph('After'),
      ),
    });
    const editor = await field.editor();
    // The caret in the text.
    await field.user.click(within(editor).getByText('After'));
    await waitFor(() => {
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-selected',
        'false',
      );
    });
    expect(screen.queryByRole('slider')).toBeNull();

    // Selected, it shows; once the field cannot be edited, it goes.
    field.change({ value: doc(block({ assetId: 'a1' })), autoFocus: true });
    expect(
      await screen.findByRole('slider', { name: 'Display size' }),
    ).toBeInTheDocument();
    field.change({
      value: doc(block({ assetId: 'a1' })),
      autoFocus: true,
      readOnly: true,
    });
    await waitFor(() => {
      expect(screen.queryByRole('slider')).toBeNull();
    });
  });

  it('goes with the frame when focus leaves the field, the block still selected', async () => {
    const { field } = await openOnBlock();
    render(<button type="button">Elsewhere</button>);
    expect(handle()).toBeInTheDocument();

    await field.user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await waitFor(() => {
      expect(screen.queryByRole('slider')).toBeNull();
    });
    expect(screen.getByTestId('view')).toHaveAttribute('data-selected', 'true');
  });

  it.each([
    ['{ArrowDown}', null, 'large'],
    ['{ArrowLeft}', null, 'large'],
    ['{ArrowUp}', 'small', 'medium'],
    ['{ArrowUp}', 'large', null],
    ['{ArrowRight}', 'small', 'medium'],
    ['{Home}', 'large', 'small'],
    ['{End}', 'small', null],
  ] as const)(
    'moves a size at a time with %s, from %s to %s',
    async (key, from, to) => {
      const { field } = await openOnBlock({ size: from });
      act(() => handle().focus());

      await field.user.keyboard(key);

      await waitFor(() => {
        expect(attributesShown().size).toBe(to);
      });
      expect(field.lastDocument()?.content?.[0]).toMatchObject({
        type: 'assetBlock',
        attrs: { size: to },
      });
      // Focus stays on the handle, which names the new size.
      expect(handle()).toHaveFocus();
      expect(handle()).toHaveAttribute(
        'aria-valuetext',
        to === null
          ? 'Full width'
          : { small: 'Small', medium: 'Medium', large: 'Large' }[to],
      );
    },
  );

  it('changes nothing past either end', async () => {
    const { field } = await openOnBlock({ size: 'small' });
    act(() => handle().focus());

    await field.user.keyboard('{ArrowDown}{Home}');

    expect(attributesShown().size).toBe('small');
    expect(field.onChange).not.toHaveBeenCalled();
  });

  it('returns to the text with Escape, where one undo takes the size back', async () => {
    const { field, editor } = await openOnBlock({ size: 'small' });
    act(() => handle().focus());
    await field.user.keyboard('{ArrowUp}');
    await waitFor(() => {
      expect(attributesShown().size).toBe('medium');
    });

    await field.user.keyboard('{Escape}');
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
    expect(screen.getByTestId('view')).toHaveAttribute('data-selected', 'true');
    await field.user.keyboard(withMod('z'));

    await waitFor(() => {
      expect(attributesShown().size).toBe('small');
    });
  });
});

describe('a field that cannot be edited', () => {
  it.each([
    ['disabled', { disabled: true }],
    ['read-only', { readOnly: true }],
  ] as const)('disables the insert buttons when %s', async (_kind, props) => {
    const field = renderField({
      ...props,
      pick: vi.fn(() => Promise.resolve('a1')),
    });
    await field.editor();

    for (const name of ['Insert image', 'Insert audio', 'Insert video']) {
      expect(toolbar().getByRole('button', { name })).toBeDisabled();
    }
  });

  it('tells the view it cannot edit', async () => {
    const field = renderField({
      readOnly: true,
      value: doc(block({ assetId: 'a1' }), paragraph('After')),
    });
    await field.editor();

    expect(screen.getByTestId('view')).toHaveAttribute(
      'data-editable',
      'false',
    );
  });

  // The view is the consumer's and may be showing a control at the moment
  // the field stops being editable: a form disables its fields as it submits.
  it.each([
    ['disabled', { disabled: true }],
    ['read-only', { readOnly: true }],
  ] as const)(
    'tells a view already drawn when the field becomes %s, and changes nothing for it',
    async (_kind, props) => {
      const value = doc(block({ assetId: 'a1' }), paragraph('After'));
      const field = renderField({ value });
      await field.editor();
      expect(screen.getByTestId('view')).toHaveAttribute(
        'data-editable',
        'true',
      );

      field.change(props);

      await waitFor(() => {
        expect(screen.getByTestId('view')).toHaveAttribute(
          'data-editable',
          'false',
        );
      });
      await field.user.click(
        screen.getByRole('button', { name: 'Make large' }),
      );
      await field.user.click(
        screen.getByRole('button', { name: 'Remove block' }),
      );

      expect(attributesShown()).toMatchObject({ assetId: 'a1', size: null });
      expect(field.onChange).not.toHaveBeenCalled();

      // And it can be changed again once the field can.
      field.change({ disabled: false, readOnly: false });
      await waitFor(() => {
        expect(screen.getByTestId('view')).toHaveAttribute(
          'data-editable',
          'true',
        );
      });
      await field.user.click(
        screen.getByRole('button', { name: 'Make large' }),
      );
      await waitFor(() => {
        expect(attributesShown().size).toBe('large');
      });
    },
  );
});
