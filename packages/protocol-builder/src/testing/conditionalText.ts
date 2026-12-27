import { screen, within } from '@testing-library/react';

import { chooseFromInsertMenu } from './insertMenu.ts';

/** What the settings of conditional text are called, as a `group`. */
export const CONDITIONAL_TEXT_SETTINGS = { name: 'Conditional text settings' };

type User = Readonly<{ click: (element: Element) => Promise<void> }>;

/** The settings of the conditional text that is open. */
export const findConditionalTextSettings = () =>
  screen.findByRole('group', CONDITIONAL_TEXT_SETTINGS);

/** Whether the settings of any conditional text are open. */
export const conditionalTextSettingsAreOpen = (): boolean =>
  screen.queryAllByRole('group', CONDITIONAL_TEXT_SETTINGS).length > 0;

/**
 * Puts conditional text in from the Insert menu (of `editor`, where more than
 * one editor on the page has one), chooses what its cases depend on, and
 * gives back its settings.
 */
export const insertConditionalText = async (
  user: User,
  kind = /^Rules/,
  editor?: HTMLElement,
): Promise<HTMLElement> => {
  await chooseFromInsertMenu(user, /^Conditional text/, editor);
  const settings = await findConditionalTextSettings();
  await user.click(within(settings).getByRole('option', { name: kind }));
  await within(settings).findByRole('combobox', { name: /Cases depend on/ });
  return settings;
};
