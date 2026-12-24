import { dynamicAttributeUsesOf } from '@codaco/protocol-builder-core/derived/dynamicAttributes';
import type { RootState } from '~/ducks/modules/root';

import { getProtocol } from '../protocol';

const NO_USES: ReturnType<typeof dynamicAttributeUsesOf> = new Map();

export const getDynamicAttributeUses = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? dynamicAttributeUsesOf(protocol) : NO_USES;
};
