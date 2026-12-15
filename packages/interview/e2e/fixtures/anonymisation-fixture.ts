import type { Locator, Page } from '@playwright/test';

import { FormFixture } from './stage-fixture.js';

const RELEASE_KEY_DERIVATION_EVENT = 'e2e:release-key-derivation';

const SUCCESS_MESSAGE = 'Passphrase accepted! Click "Next" to continue.';

// The toast that asks for the passphrase says this, and so does the
// Anonymisation stage when it asks for a passphrase chosen earlier.
const LOCKED_ANSWERS_TEXT =
  'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.';

/**
 * Fixture for Anonymisation stages and the passphrase prompter.
 *
 * The stage renders an inline passphrase form over an animated
 * EncryptionBackground. In an interview without a passphrase it asks for one
 * to be chosen (Passphrase + Confirm Passphrase, with length rules); once one
 * has been chosen, a remounted interview asks for it again (one Passphrase
 * field and a line saying it was chosen earlier). Once the passphrase is
 * accepted on the stage the form goes, and a success toast at the top centre
 * says so until the stage is left; a return to the stage shows only its
 * explanation. When a later stage needs the key and it
 * is not in force, the shared PassphrasePrompter appears in the same choose or
 * verify mode: a toast at the top centre that opens its dialog, which leaves a
 * key button beside Exit when it is closed.
 *
 * Locators cite packages/interview/src/interfaces/Anonymisation/Anonymisation.tsx
 * and packages/interview/src/components/PassphrasePrompter.tsx.
 *
 * Owned by the Anonymisation matrix scenarios; instantiated directly in each
 * scenario's run() rather than hung off StageFixture.
 */
export class AnonymisationFixture {
  readonly page: Page;
  private readonly form: FormFixture;

  constructor(page: Page) {
    this.page = page;
    this.form = new FormFixture(page);
  }

  /**
   * Passphrase field — `Field name="passphrase"`, rendered both by the stage's
   * own form and by the PassphrasePrompter dialog, which is why the prompter
   * has no separate accessor: this locates whichever is present.
   */
  passphraseField(): Locator {
    return this.form.field('passphrase').locator('input');
  }

  /** Confirm field — `Field name="passphrase-2"`, only while choosing. */
  confirmField(): Locator {
    return this.form.field('passphrase-2').locator('input');
  }

  /** Fill both passphrase fields with the same value. */
  async fillPassphrase(value: string): Promise<void> {
    await this.passphraseField().fill(value);
    await this.confirmField().fill(value);
  }

  /** Fill the two fields with different values, to trigger the sameAs mismatch. */
  async fillMismatched(first: string, second: string): Promise<void> {
    await this.passphraseField().fill(first);
    await this.confirmField().fill(second);
  }

  /**
   * The stage's submit button, with visible text "Continue". Matched by its
   * type + visible text rather than its accessible name, because the
   * aria-label="Submit" overrides the "Continue" text for accessible-name
   * lookups.
   */
  submitButton(): Locator {
    return this.page.locator('button[type="submit"]', { hasText: 'Continue' });
  }

  async submit(): Promise<void> {
    await this.submitButton().click();
  }

  /**
   * The success toast shown when the passphrase is accepted on the stage,
   * whether it was chosen there or entered again. It is not shown when Next
   * submits the passphrase, nor on a return to the stage, and it closes when
   * the stage is left.
   */
  acceptedToast(): Locator {
    return this.page.getByRole('dialog').filter({ hasText: SUCCESS_MESSAGE });
  }

  /**
   * The line the stage shows above the entering form when a passphrase was
   * chosen earlier in this interview and has to be entered again. Looked for
   * inside the stage's form, because the navigation gives the same sentence
   * to screen readers, and the toast shows it when a screen needs the
   * passphrase.
   */
  chosenEarlierNotice(): Locator {
    return this.page
      .locator('form', { has: this.form.field('passphrase') })
      .getByText(LOCKED_ANSWERS_TEXT, { exact: true });
  }

  /** The live status line shown while an entered passphrase is checked. */
  checkingStatus(): Locator {
    return this.page
      .getByRole('status')
      .filter({ hasText: 'Checking your passphrase…' });
  }

  /** Field-level error for the passphrase field. */
  passphraseError(): Locator {
    return this.page.getByTestId('passphrase-field-error');
  }

  /** Field-level error for the confirm field. */
  confirmError(): Locator {
    return this.page.getByTestId('passphrase-2-field-error');
  }

  /**
   * Reveal the masked passphrase field — PasswordField renders one "Show
   * password" toggle per field, so target the first (the passphrase field's
   * own toggle).
   */
  async togglePasswordVisibility(): Promise<void> {
    await this.page
      .getByRole('button', { name: 'Show password' })
      .first()
      .click();
  }

  /**
   * The button of the toast that asks for the passphrase, named by the
   * toast's words. Shown while a screen needs the interview's key, it is not
   * in force, and the toast was not closed.
   */
  prompterBanner(): Locator {
    return this.page.getByRole('button', {
      name: LOCKED_ANSWERS_TEXT,
      exact: true,
    });
  }

  /** The whole toast that asks for the passphrase, with its icon. */
  prompterToast(): Locator {
    return this.page
      .getByRole('dialog')
      .filter({ has: this.page.getByTestId('passphrase-banner') });
  }

  /** The key button the toast leaves beside Exit when it is closed. */
  prompterKeyButton(): Locator {
    return this.page.getByRole('button', {
      name: 'Passphrase',
      exact: true,
    });
  }

  /** The prompter in whichever form it is shown: the toast or the key. */
  prompter(): Locator {
    return this.prompterBanner().or(this.prompterKeyButton());
  }

  async dismissPrompterBanner(): Promise<void> {
    await this.prompterToast()
      .getByRole('button', { name: 'Close', exact: true })
      .click();
  }

  /**
   * The prompter dialog. Its title is "Passphrase" whether the interview has
   * one yet or not.
   */
  prompterDialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Passphrase', exact: true });
  }

  prompterSubmitButton(): Locator {
    return this.page.getByRole('button', { name: 'Continue' });
  }

  async openPrompter(): Promise<void> {
    await this.prompter().click();
    // The toast is a dialog too, so the prompter's is found by its name.
    await this.prompterDialog().waitFor({ state: 'visible' });
  }

  /** Enter a passphrase in the prompter's verify mode and submit it. */
  async submitPrompterPassphrase(value: string): Promise<void> {
    await this.passphraseField().fill(value);
    await this.prompterSubmitButton().click();
  }

  /** Choose a passphrase in the prompter's choose mode and submit it. */
  async choosePrompterPassphrase(value: string): Promise<void> {
    await this.fillPassphrase(value);
    await this.prompterSubmitButton().click();
  }

  /**
   * Holds every key derivation the page starts until the returned function is
   * called, so the "checking" state that otherwise lasts only as long as one
   * PBKDF2 derivation can be observed deterministically.
   */
  async holdKeyDerivation(): Promise<() => Promise<void>> {
    await this.page.evaluate((eventName) => {
      const subtle = crypto.subtle;
      const deriveKey = subtle.deriveKey.bind(subtle);
      const released = new Promise<void>((resolve) => {
        window.addEventListener(eventName, () => resolve(), { once: true });
      });
      Object.defineProperty(subtle, 'deriveKey', {
        configurable: true,
        value: async (...args: unknown[]) => {
          await released;
          return Reflect.apply(deriveKey, undefined, args);
        },
      });
    }, RELEASE_KEY_DERIVATION_EVENT);

    return async () => {
      await this.page.evaluate((eventName) => {
        window.dispatchEvent(new Event(eventName));
      }, RELEASE_KEY_DERIVATION_EVENT);
    };
  }
}
