import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Popover, PopoverContent, PopoverTrigger } from '../../../Popover';
import {
  BlockDeleteButton,
  BlockSettingsButton,
} from '../richText/blockButtons';
import {
  doc,
  field,
  json,
  paragraph,
  press,
  renderSections,
  text,
} from './sectionEditor';

describe("a block's settings button", () => {
  it('shows the selected colour while the settings it opens are open', async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger
          nativeButton
          render={<BlockSettingsButton name="Field settings" />}
        />
        <PopoverContent aria-label="Field settings">Settings</PopoverContent>
      </Popover>,
    );
    const button = screen.getByRole('button', { name: 'Field settings' });
    // Enter on the selected block presses it.
    expect(button).toHaveAttribute('data-block-action');
    expect(button).not.toHaveClass('bg-selected');

    await user.click(button);
    await screen.findByRole('dialog', { name: 'Field settings' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveClass('bg-selected');

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(button).toHaveAttribute('aria-expanded', 'false'),
    );
    expect(button).not.toHaveClass('bg-selected');
  });
});

describe("a block's delete button", () => {
  it('is a destructive icon button named by what it deletes, which Enter on the block does not press', async () => {
    const remove = vi.fn();
    const user = userEvent.setup();
    render(<BlockDeleteButton name="Delete field" onClick={remove} />);
    const button = screen.getByRole('button', { name: 'Delete field' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('data-block-button', 'delete');
    expect(button).not.toHaveAttribute('data-block-action');
    await user.click(button);
    expect(remove).toHaveBeenCalledOnce();
  });

  it('is reached from the selected block by Tab, after its settings button, and deletes that block, which undo puts back', async () => {
    const user = userEvent.setup();
    const view = renderSections({
      value: doc(
        field('f1', 'name', 'What is your name?'),
        field('f2', 'age', 'How old are you?'),
        paragraph(text('After')),
      ),
    });
    const editor = await view.editor();
    const before = json(editor);
    const second = editor.state.doc.child(0).nodeSize;

    // The second field selected, as Escape from its question selects it.
    act(() => {
      editor.chain().focus().setNodeSelection(second).run();
    });
    // Its tab is drawn as it is selected.
    const settings = await screen.findByRole('button', {
      name: 'Field settings',
    });
    press(editor, 'Tab');
    expect(settings).toHaveFocus();
    await user.tab();
    const remove = screen.getByRole('button', { name: 'Delete field' });
    expect(remove).toHaveFocus();
    // Only the selected field's tab is drawn.
    expect(
      within(screen.getByTestId('field-f2')).getByRole('button', {
        name: 'Delete field',
      }),
    ).toBe(remove);

    await user.keyboard('{Enter}');
    expect(json(editor)).toEqual(
      doc(field('f1', 'name', 'What is your name?'), paragraph(text('After'))),
    );
    // Focus is back in the text, not left on a button that has gone.
    expect(editor.view.hasFocus()).toBe(true);

    press(editor, 'z', { mod: true });
    expect(json(editor)).toEqual(before);
  });
});
