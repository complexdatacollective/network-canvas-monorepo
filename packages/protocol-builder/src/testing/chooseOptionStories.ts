import { userEvent, within } from 'storybook/test';

/** Opens the list of the select `control` and chooses the option `name`. */
export async function chooseOption(
  canvasElement: HTMLElement,
  control: HTMLElement,
  name: RegExp | string,
): Promise<void> {
  await userEvent.click(control);
  await userEvent.click(
    await within(canvasElement.ownerDocument.body).findByRole('option', {
      name,
    }),
  );
}
