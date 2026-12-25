import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect } from 'vitest';

/** The name of the dialog in which a rule is written. */
export const RULE_EDITOR = 'Construct a Rule';

/** The open rule editor, once it is drawn. */
export const findRuleEditor = (): Promise<HTMLElement> =>
  screen.findByRole('dialog', { name: RULE_EDITOR });

/** Waits until the rule editor has closed. */
export const ruleEditorClosed = (): Promise<void> =>
  waitFor(() =>
    expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
  );

/** Makes the rule about a function, and chooses the one that `name` matches. */
export const chooseFunction = async (
  user: UserEvent,
  editor: HTMLElement,
  name: RegExp,
): Promise<void> => {
  await user.click(within(editor).getByRole('radio', { name: /^Function/ }));
  await user.click(await within(editor).findByRole('option', { name }));
};

/**
 * Presses the button that saves the rule, and nothing more: for a rule that
 * may be refused, or a rule editor that the test keeps open.
 */
export const pressFinishAndClose = (user: UserEvent): Promise<void> =>
  user.click(screen.getByRole('button', { name: 'Finish and Close' }));

/** Saves the rule, which closes the rule editor. */
export const saveRule = async (user: UserEvent): Promise<void> => {
  await pressFinishAndClose(user);
  await ruleEditorClosed();
};
