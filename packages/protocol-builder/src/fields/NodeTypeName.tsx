import type { Codebook } from '@codaco/protocol-validation';

import { codebookLabel } from '../rules/ruleCodebook.ts';
import NodeTypeGlyph from './NodeTypeGlyph.tsx';

/** A node type in a list: its glyph beside its name. */
export default function NodeTypeName({
  codebook,
  typeId,
}: Readonly<{ codebook: Readonly<Codebook> | undefined; typeId: string }>) {
  const definition = codebook?.node?.[typeId];
  return (
    <span className="flex min-w-0 items-center gap-3" data-node-type={typeId}>
      <NodeTypeGlyph definition={definition} />
      <span dir="auto" className="text-match-parent min-w-0 wrap-break-word">
        {codebookLabel(definition?.name, typeId)}
      </span>
    </span>
  );
}
