import type { UnknownAction } from '@reduxjs/toolkit';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { protocolOperationApplied } from '../activeProtocol';

type StoreWithProtocol = Readonly<{
  getState: () => Readonly<{
    activeProtocol: Readonly<{ present: CurrentProtocol | null }>;
  }>;
  dispatch: (action: UnknownAction) => unknown;
}>;

/**
 * Changes the open protocol of a test store with the action that every change
 * to a protocol dispatches, for a test that needs a change and not a particular
 * way to make one.
 */
export const changeProtocol = (
  store: StoreWithProtocol,
  changes: Partial<CurrentProtocol>,
): void => {
  const { present } = store.getState().activeProtocol;
  if (present === null) throw new Error('No protocol is open');
  store.dispatch(protocolOperationApplied({ ...present, ...changes }));
};
