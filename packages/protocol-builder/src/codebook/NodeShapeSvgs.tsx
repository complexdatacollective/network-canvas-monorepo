import type { ReactNode } from 'react';

import { useOptionalProtocolBuilderContext } from '../state/context.ts';
import { useNodeShapeSvgs, usePendingNodeShapes } from './useNodeShapeSvgs.ts';

type NodeShapeSvgsProps = Readonly<{
  assets: readonly string[];
  children: (
    shapeSvgs: Readonly<Record<string, string>>,
    /** The assets that are still being read (`usePendingNodeShapes`). */
    pending: readonly string[],
  ) => ReactNode;
}>;

const NO_SVGS: Readonly<Record<string, string>> = Object.freeze({});
const NO_ASSETS: readonly string[] = Object.freeze([]);

function HostedNodeShapeSvgs({ assets, children }: NodeShapeSvgsProps) {
  return children(useNodeShapeSvgs(assets), usePendingNodeShapes(assets));
}

/**
 * `useNodeShapeSvgs` for a component that may be drawn outside a
 * `ProtocolBuilder`. There nothing is read, and every custom shape falls back
 * to a built-in one.
 */
export default function NodeShapeSvgs({
  assets,
  children,
}: NodeShapeSvgsProps) {
  return useOptionalProtocolBuilderContext() === undefined ? (
    children(NO_SVGS, NO_ASSETS)
  ) : (
    <HostedNodeShapeSvgs assets={assets}>{children}</HostedNodeShapeSvgs>
  );
}
