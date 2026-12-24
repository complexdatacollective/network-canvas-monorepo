import { layoutEntriesOf } from '@codaco/protocol-builder-core/derived/layouts';
import type { RootState } from '~/ducks/modules/root';

import { getProtocol } from '../protocol';

const NO_LAYOUTS: ReturnType<typeof layoutEntriesOf> = [];

export const getLayoutEntries = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? layoutEntriesOf(protocol) : NO_LAYOUTS;
};
