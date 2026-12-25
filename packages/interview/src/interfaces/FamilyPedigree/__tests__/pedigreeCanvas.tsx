/**
 * What the tests that render a whole Family Pedigree stage share, beside
 * `stubMeasuredLayout`: the encrypted answers of an earlier visit, the
 * passphrase that protects them, and how the people on the canvas are found.
 */

import { screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { expect } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import type { SyntheticInterview } from '@codaco/protocol-utilities';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
} from '@codaco/shared-consts';

import {
  deriveInterviewKey,
  encryptValue,
} from '../../Anonymisation/encryptionFormat';

type Payload = ReturnType<SyntheticInterview['getInterviewPayload']>;
type User = ReturnType<typeof userEvent.setup>;

export function WithoutMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      {children}
    </AnimationProvider>
  );
}

/** The passphrase that protected the interview on an earlier visit. */
export const PASSPHRASE = 'correct horse battery staple';

/**
 * Makes the study encrypt the attribute `variableId`, and stores `answers` to
 * it (by person id) as an earlier visit protected with `PASSPHRASE` saved them.
 */
export async function encryptAnswers(
  payload: Payload,
  variableId: string,
  answers: Readonly<Record<string, string>>,
): Promise<void> {
  const key = await deriveInterviewKey(PASSPHRASE, payload.id);
  for (const [nodeId, answer] of Object.entries(answers)) {
    const node = payload.network.nodes.find(
      (candidate) => candidate[entityPrimaryKeyProperty] === nodeId,
    );
    if (node === undefined) throw new Error(`No ${nodeId} in the network`);
    const nodeType = payload.protocol.codebook.node?.[node.type] as
      | { variables: Record<string, { encrypted?: boolean }> }
      | undefined;
    const variable = nodeType?.variables[variableId];
    if (variable === undefined) throw new Error(`No attribute ${variableId}`);
    variable.encrypted = true;
    const { data, iv } = await encryptValue(key, answer, {
      nodeId,
      variableId,
    });
    node[entityAttributesProperty][variableId] = data;
    node[entitySecureAttributesMeta] = {
      ...node[entitySecureAttributesMeta],
      [variableId]: { iv },
    };
  }
}

/** Enters the passphrase in the open dialog, and waits for it to be accepted. */
export async function answerPassphraseDialog(user: User): Promise<void> {
  const dialog = await screen.findByRole('dialog', { name: 'Passphrase' });
  await user.type(
    within(dialog).getByLabelText(/^Passphrase/, { selector: 'input' }),
    PASSPHRASE,
  );
  await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
  // Deriving the key takes a moment.
  await waitFor(
    () =>
      expect(
        screen.queryByRole('dialog', { name: 'Passphrase' }),
      ).not.toBeInTheDocument(),
    { timeout: 30_000 },
  );
}

/** Enters the passphrase through the banner that asks for it. */
export async function enterPassphrase(user: User): Promise<void> {
  await user.click(screen.getByTestId('passphrase-banner'));
  await answerPassphraseDialog(user);
  await waitFor(
    () =>
      expect(screen.queryByTestId('passphrase-banner')).not.toBeInTheDocument(),
    { timeout: 30_000 },
  );
}

const personNode = (id: string): HTMLElement => {
  const node = document.querySelector(`[data-person-id="${id}"]`);
  if (!(node instanceof HTMLElement)) throw new Error(`No ${id} drawn`);
  return node;
};

/** A person's symbol, where nothing hides the canvas from a screen reader. */
export const personButton = (id: string): HTMLElement =>
  within(personNode(id)).getByRole('button');

/** A person's symbol, also while the panel that is open hides the canvas. */
export const symbolOf = (id: string): HTMLElement =>
  within(personNode(id)).getAllByRole('button', { hidden: true })[0]!;

export const panel = (): HTMLElement =>
  screen.getByTestId('pedigree-person-panel');

/** The ids of the relatives being added, who are not of the recorded family. */
export const addedIds = (): string[] =>
  screen
    .getAllByTestId('pedigree-person')
    .map((node) => node.dataset.personId ?? '')
    .filter((id) => !['ego', 'mum', 'dad', 'sis1', 'sis2'].includes(id));

/** The id of the relative being added. */
export const addedId = (): string => {
  const [added] = addedIds();
  if (added === undefined) throw new Error('No relative being added is drawn');
  return added;
};
