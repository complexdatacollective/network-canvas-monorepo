import { useMemo } from 'react';

import { codebookLabel } from '../../../rules/ruleCodebook.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';

export type EntityTypeNames = Readonly<{
  nodeType: (type: string) => string;
  edgeType: (type: string) => string;
}>;

/** The names of node types and edge types, as the codebook calls them. */
export function useEntityTypeNames(): EntityTypeNames {
  const { codebook } = useProtocolContext();
  return useMemo(
    () => ({
      nodeType: (type) =>
        codebookLabel(
          codebook.node !== undefined && Object.hasOwn(codebook.node, type)
            ? codebook.node[type]?.name
            : undefined,
          type,
        ),
      edgeType: (type) =>
        codebookLabel(
          codebook.edge !== undefined && Object.hasOwn(codebook.edge, type)
            ? codebook.edge[type]?.name
            : undefined,
          type,
        ),
    }),
    [codebook],
  );
}
