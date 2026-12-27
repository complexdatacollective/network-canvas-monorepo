import { screen, within } from '@testing-library/react';

/**
 * The Insert button of `editor`'s toolbar, for a page with several editors.
 * The toolbar is beside the text, in the nearest ancestor that has one.
 */
const insertButtonOf = (editor: HTMLElement): HTMLElement => {
  let field = editor.parentElement;
  while (field !== null && field.querySelector('[role="toolbar"]') === null) {
    field = field.parentElement;
  }
  if (field === null) throw new Error('The editor has no toolbar.');
  return within(field).getByRole('button', { name: 'Insert' });
};

/**
 * Opens the Insert menu and chooses the item that `item` names. `editor` is
 * needed where more than one editor on the page has the menu.
 */
export const chooseFromInsertMenu = async (
  user: Readonly<{ click: (element: Element) => Promise<void> }>,
  item: RegExp,
  editor?: HTMLElement,
): Promise<void> => {
  await user.click(
    editor === undefined
      ? screen.getByRole('button', { name: 'Insert' })
      : insertButtonOf(editor),
  );
  await user.click(await screen.findByRole('menuitem', { name: item }));
};
