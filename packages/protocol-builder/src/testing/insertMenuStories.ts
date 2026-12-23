import { userEvent, within } from 'storybook/test';

/** Opens the editor's Insert menu and chooses the item that `item` names. */
export async function chooseFromInsertMenu(
  canvasElement: HTMLElement,
  item: RegExp,
): Promise<void> {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'Insert' }),
  );
  await userEvent.click(
    await within(canvasElement.ownerDocument.body).findByRole('menuitem', {
      name: item,
    }),
  );
}
