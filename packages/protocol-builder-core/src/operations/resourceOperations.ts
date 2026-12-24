import { produce } from 'immer';

import {
  assetBlockUrl,
  collectAssetReferences,
  type CurrentProtocol,
  readAssetBlockUrl,
} from '@codaco/protocol-validation';
import { valueAtPath } from '@codaco/shared-consts';

import { setAtPath } from './setAtPath.ts';

// The address of a file in markdown: a link's destination, or a reference
// definition's, with or without angle brackets. Markdown also lets the colon
// be escaped or written as a character reference.
const FILE_ADDRESS =
  /(\]\(\s*<?|\]:\s*<?)asset(?::|\\:|&#58;|&colon;)([^?)>\s]+)/gi;

const textWithResource = (text: string, from: string, to: string): string =>
  text.replace(FILE_ADDRESS, (address, opening: string, encodedId: string) =>
    readAssetBlockUrl(`asset:${encodedId}`)?.block.assetId === from
      ? `${opening}${assetBlockUrl({ assetId: to })}`
      : address,
  );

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
        value === from ? to : textWithResource(value, from, to),
      );
    }
  });
};
