import { NodeColorSequence } from '@codaco/protocol-validation';

import { protocolColor } from '../protocolColor.ts';
import { codebookLabel, DEFAULT_NODE_COLOR } from '../rules/ruleCodebook.ts';
import { useEntityTypes } from '../state/hooks.ts';
import type { EdgeArrows } from './edgeGlyph.ts';
import {
  edgeColorStyle,
  EdgeGlyph,
  useEdgeTypeColor,
} from './EdgeTypeChip.tsx';

/** The node types at one end of the pill, one under another. */
function NodeTypeNames({ types }: Readonly<{ types: readonly string[] }>) {
  const summaries = useEntityTypes('node');
  return (
    <span className="flex min-w-0 flex-col">
      {types.map((type) => {
        const summary = summaries.find(({ id }) => id === type);
        const color =
          NodeColorSequence.find((candidate) => candidate === summary?.color) ??
          DEFAULT_NODE_COLOR;
        return (
          <span key={type} className="flex min-w-0 items-center gap-1.5">
            <span
              className="size-[0.8em] shrink-0 rounded-full"
              style={{ backgroundColor: protocolColor(color) }}
            />
            {/* The researcher's name for the type reads in its own direction. */}
            <span dir="auto" className="text-match-parent min-w-0 break-words">
              {codebookLabel(summary?.name, type)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Edges between node types, drawn as a short sentence in a pill: the node
 * types at the start, a line in the colour of the edge type with the type's
 * name on it, and the node types at the end, with an arrowhead at each end
 * that the edges point to. The pill is a drawing only, so screen readers skip
 * it; put the sentence that it stands for beside it.
 */
export function CensusPairPill({
  start,
  end,
  edgeType,
  arrows,
}: Readonly<{
  start: readonly string[];
  end: readonly string[];
  edgeType: string;
  arrows: EdgeArrows;
}>) {
  const edges = useEntityTypes('edge');
  const color = useEdgeTypeColor(edgeType);
  const summary = edges.find(({ id }) => id === edgeType);
  const atStart = arrows === 'start' || arrows === 'both';
  const atEnd = arrows === 'end' || arrows === 'both';
  return (
    <span
      aria-hidden="true"
      className="bg-surface-2 text-surface-2-contrast inline-flex max-w-full min-w-0 items-center gap-2 rounded-sm px-3 py-1 text-sm"
    >
      <NodeTypeNames types={start} />
      <span
        className="flex min-w-0 shrink items-center gap-1"
        style={edgeColorStyle(color)}
      >
        <EdgeGlyph
          arrows={atStart ? 'start' : 'none'}
          endpoints={false}
          className="h-4 w-8"
        />
        <span dir="auto" className="text-match-parent min-w-0 break-words">
          {codebookLabel(summary?.name, edgeType)}
        </span>
        <EdgeGlyph
          arrows={atEnd ? 'end' : 'none'}
          endpoints={false}
          className="h-4 w-8"
        />
      </span>
      <NodeTypeNames types={end} />
    </span>
  );
}
