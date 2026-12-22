import { waitFor, within } from '@testing-library/react';

/**
 * Chooses an option of a styled select (`form/fields/Select/Styled`) as a
 * researcher does: opens its list and presses the option with this name.
 */
export const chooseSelectOption = async (
  user: Readonly<{ click: (element: Element) => Promise<void> }>,
  select: HTMLElement,
  name: string,
): Promise<void> => {
  await user.click(select);
  const list = await waitFor(() => {
    const drawn = select.ownerDocument.getElementById(
      select.getAttribute('aria-controls') ?? '',
    );
    if (drawn === null) throw new Error('The select has not opened its list.');
    return drawn;
  });
  await user.click(within(list).getByRole('option', { name }));
  await waitFor(() => {
    if (select.getAttribute('aria-expanded') === 'true') {
      throw new Error('The select has not closed its list.');
    }
  });
};
