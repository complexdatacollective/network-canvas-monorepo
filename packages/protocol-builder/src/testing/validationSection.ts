import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/**
 * Switches on the Validation section of an attribute, whose rules are drawn
 * only while it is on. It is on already for an attribute that has rules or
 * dates, and is then left alone.
 *
 * `scope` is where to look for the section: the page, or the dialog or
 * settings that contain it.
 */
export async function switchOnValidation(
  user: Pick<UserEvent, 'click'>,
  scope: Pick<typeof screen, 'findByRole'> = screen,
): Promise<void> {
  const toggle = await scope.findByRole('switch', { name: 'Validation' });
  if (toggle.getAttribute('aria-checked') !== 'true') await user.click(toggle);
  // Every type of attribute has at least one rule to choose.
  await scope.findByRole('checkbox', { name: 'Required answer' });
}
