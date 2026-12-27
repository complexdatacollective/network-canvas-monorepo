import type { Codebook } from '@codaco/protocol-validation';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';

import { codebookLabel } from '../rules/ruleCodebook.ts';
import { asEdgeColor, edgeColorStyle, EdgeGlyph } from './EdgeTypeChip.tsx';

/**
 * A small edge in an edge type's own colour, with an arrow where the type is
 * directed, for a place that writes the type's name beside it. It may be drawn
 * outside a `ProtocolBuilder` (the translation table, the codebook).
 */
export function EdgeTypeGlyph({
  codebook,
  typeId,
}: Readonly<{ codebook: Readonly<Codebook> | undefined; typeId: string }>) {
  return (
    <span
      aria-hidden
      className="flex shrink-0"
      style={edgeColorStyle(asEdgeColor(codebook?.edge?.[typeId]?.color))}
    >
      <EdgeGlyph
        arrows={isDirectedEdgeType(codebook ?? {}, typeId) ? 'end' : 'none'}
        endpoints
        className="h-4 w-9"
      />
    </span>
  );
}

/** An edge type in a list: its glyph beside its name. */
export default function EdgeTypeName({
  codebook,
  typeId,
}: Readonly<{ codebook: Readonly<Codebook> | undefined; typeId: string }>) {
  return (
    <span className="flex min-w-0 items-center gap-3" data-edge-type={typeId}>
      <EdgeTypeGlyph codebook={codebook} typeId={typeId} />
      <span dir="auto" className="text-match-parent min-w-0 wrap-break-word">
        {codebookLabel(codebook?.edge?.[typeId]?.name, typeId)}
      </span>
    </span>
  );
}
