import { produce } from 'immer';

import {
  collectAssetReferences,
  type CurrentProtocol,
  messageWithAssetReplaced,
} from '@codaco/protocol-validation';
import { valueAtPath } from '@codaco/shared-consts';

import { setAtPath } from './setAtPath.ts';

/**
 * `protocol` with everything that uses the resource `from` using `to`: each
 * setting that names it, and each block in the text that shows it. The
 * resources themselves are left as they are.
 */
export const withResourceReplaced = (
  protocol: CurrentProtocol,
  from: string,
  to: string,
): CurrentProtocol => {
  const uses = collectAssetReferences(protocol).filter(
    ({ assetId }) => assetId === from,
  );
  return produce(protocol, (draft) => {
    for (const { path } of uses) {
      // Two blocks in one string have one path, so the current value is read.
      const value: unknown = valueAtPath(draft, path);
      if (typeof value !== 'string') continue;
      setAtPath(
        draft,
        path,
        value === from ? to : messageWithAssetReplaced(value, from, to),
      );
    }
  });
};
