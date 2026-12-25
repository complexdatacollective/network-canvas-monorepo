import { createContext, useContext } from 'react';

import type { RpcAdapter } from '@codaco/effect-query/types';
import type { ProtocolBuilderRpcs } from '@codaco/protocol-builder-core/contract';
import type {
  Presence,
  ReadOnlyReason,
} from '@codaco/protocol-builder-core/contract/schemas';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import type { EditorAccess } from '../host/editorHost.ts';

export type ProtocolBuilderAdapter = RpcAdapter<ProtocolBuilderRpcs>;

export type ProtocolBuilderContextValue = Readonly<{
  adapter: ProtocolBuilderAdapter;
  protocolId: string;
  /** What the host lets this person do, whatever a stage's own lock says. */
  access?: EditorAccess;
}>;

const ProtocolBuilderContext = createContext<
  ProtocolBuilderContextValue | undefined
>(undefined);

export const ProtocolBuilderProvider = ProtocolBuilderContext.Provider;

export function useProtocolBuilderContext(): ProtocolBuilderContextValue {
  const value = useContext(ProtocolBuilderContext);
  if (value === undefined) {
    throw new Error('a protocol-builder hook was used outside ProtocolBuilder');
  }
  return value;
}

/**
 * The protocol host above this component, or `undefined` where there is none:
 * for a reader that draws something either way, such as a node's custom shape.
 */
export function useOptionalProtocolBuilderContext():
  | ProtocolBuilderContextValue
  | undefined {
  return useContext(ProtocolBuilderContext);
}

/**
 * Whether there is a protocol host above this component at all.
 *
 * The one question about this context with an answer outside a
 * `ProtocolBuilder`, and the reason it needs one: a control that offers to
 * WRITE to the protocol beside the value it displays — the attribute pill's
 * rename — has nothing to write to where there is no protocol, so it is drawn
 * as the statement it otherwise is. Asking that must not be the thing that
 * throws.
 */
export function useHasProtocolBuilderHost(): boolean {
  return useContext(ProtocolBuilderContext) !== undefined;
}

/**
 * Cache entry for who holds one section's lock, empty when nobody is known
 * to, and for why the host opened the section read-only when it did.
 */
export type LockState = Readonly<{
  holder?: Presence;
  reason?: ReadOnlyReason;
}>;

export function lockQueryKey(
  protocolId: string,
  sectionId: ProtocolSectionId,
): readonly unknown[] {
  return ['protocol-builder', protocolId, 'lock', sectionId];
}

export function presenceQueryKey(protocolId: string): readonly unknown[] {
  return ['protocol-builder', protocolId, 'presence'];
}
