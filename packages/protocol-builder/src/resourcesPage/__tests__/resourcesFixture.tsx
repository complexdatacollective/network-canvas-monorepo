import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type {
  Asset,
  CurrentProtocol,
  Stage,
} from '@codaco/protocol-validation';

import type { MemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';

/** A protocol with only these resources and stages. */
export const protocolWith = (
  assetManifest: Record<string, Asset>,
  stages: Stage[] = [],
): CurrentProtocol => ({ ...fixtureProtocol(), stages, assetManifest });

export const PARTICIPANTS = {
  type: 'network',
  name: 'participants.csv',
  source: 'participants.csv',
} as const;

export const CHIME = {
  type: 'audio',
  name: 'chime.mp3',
  source: 'chime.mp3',
} as const;

export const csv = (name = 'participants.csv', text = 'name\nAda') =>
  new File([text], name, { type: 'text/csv' });

export const withResources = (
  host: MemoryEditorHost,
  resources: Partial<MemoryEditorHost['resources']>,
): MemoryEditorHost => ({
  ...host,
  resources: { ...host.resources, ...resources },
});

/** Opens the menu of the card of a resource and finds one of its actions. */
export const findAction = async (resource: string, action: string) => {
  await userEvent.click(
    await screen.findByRole('button', { name: `Actions for ${resource}` }),
  );
  return await screen.findByRole('menuitem', { name: action });
};
