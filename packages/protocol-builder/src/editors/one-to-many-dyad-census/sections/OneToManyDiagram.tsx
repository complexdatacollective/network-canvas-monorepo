import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';

import type { FocalRole } from '@codaco/protocol-validation/edge-type-rules';

/** Which way the edges of a One-to-Many Dyad Census prompt point. */
export type ConnectionDirection = 'fromFocal' | 'toFocal' | 'undirected';

export const connectionDirection = (
  directed: boolean,
  focalRole: FocalRole,
): ConnectionDirection =>
  !directed ? 'undirected' : focalRole === 'target' ? 'toFocal' : 'fromFocal';

const ARROW = 'size-4 shrink-0';

function EdgeName({ name }: Readonly<{ name: string }>) {
  return (
    <span
      dir="auto"
      className="text-match-parent max-w-full text-sm font-semibold break-words"
    >
      {name}
    </span>
  );
}

/**
 * The edge between the two ends of the diagram: across the row where the two
 * ends sit side by side, and down the column where one sits above the other.
 */
function Connector({
  edgeName,
  direction,
}: Readonly<{ edgeName: string; direction: ConnectionDirection }>) {
  return (
    <div aria-hidden="true" className="text-current/70">
      <div className="hidden items-center gap-1 @xl:flex">
        {direction === 'toFocal' && (
          <ArrowLeft className={`${ARROW} rtl:-scale-x-100`} />
        )}
        <span className="h-px min-w-3 flex-1 bg-current/50" />
        <EdgeName name={edgeName} />
        <span className="h-px min-w-3 flex-1 bg-current/50" />
        {direction === 'fromFocal' && (
          <ArrowRight className={`${ARROW} rtl:-scale-x-100`} />
        )}
      </div>
      <div className="flex flex-col items-center gap-1 @xl:hidden">
        {direction === 'toFocal' && <ArrowUp className={ARROW} />}
        <span className="h-3 w-px bg-current/50" />
        <EdgeName name={edgeName} />
        <span className="h-3 w-px bg-current/50" />
        {direction === 'fromFocal' && <ArrowDown className={ARROW} />}
      </div>
    </div>
  );
}

/**
 * A One-to-Many Dyad Census prompt drawn as its edge: the focal end at the
 * start, the listed end at the end, and the edge type between them, with an
 * arrow when the edge type is directed. `description` says the same thing to
 * a screen reader. Ends whose content is the same height except for wrapped
 * text are aligned at the bottom with `alignEnds="end"`, so that what they
 * show sits on one line.
 */
export function OneToManyDiagram({
  focal,
  listed,
  edgeName,
  direction,
  description,
  alignEnds = 'start',
}: Readonly<{
  focal: ReactNode;
  listed: ReactNode;
  edgeName: string;
  direction: ConnectionDirection;
  description: string;
  alignEnds?: 'start' | 'end';
}>) {
  return (
    <div className="@container">
      <p className="sr-only">{description}</p>
      <div
        className={`grid grid-cols-1 items-center gap-2 @xl:grid-cols-[minmax(0,1fr)_minmax(6rem,auto)_minmax(0,1fr)] @xl:gap-4 ${alignEnds === 'end' ? '@xl:items-end' : '@xl:items-start'}`}
      >
        <div className="min-w-0">{focal}</div>
        {/* Bottom-aligned ends end in a small node chip, so the connector is
            raised to the middle of the chip. */}
        <div
          className={
            alignEnds === 'end' ? '@xl:self-end @xl:pb-10' : '@xl:self-center'
          }
        >
          <Connector edgeName={edgeName} direction={direction} />
        </div>
        <div className="min-w-0">{listed}</div>
      </div>
    </div>
  );
}

/**
 * A prompt's edge on one line of the list of prompts, such as
 * `person ── asks_for_advice ──▶ person, family member`.
 */
export function OneToManyConnectionLine({
  focalNames,
  listedNames,
  edgeName,
  direction,
  description,
}: Readonly<{
  focalNames: string;
  listedNames: string;
  edgeName: string;
  direction: ConnectionDirection;
  description: string;
}>) {
  return (
    <span className="mt-1 block text-sm text-current/70">
      <span className="sr-only">{description}</span>
      <span aria-hidden="true" className="flex flex-wrap items-center gap-x-2">
        <span dir="auto" className="text-match-parent">
          {focalNames}
        </span>
        <span className="flex items-center gap-1">
          {direction === 'toFocal' && (
            <ArrowLeft className={`${ARROW} rtl:-scale-x-100`} />
          )}
          <span className="h-px w-3 bg-current/50" />
          <EdgeName name={edgeName} />
          <span className="h-px w-3 bg-current/50" />
          {direction === 'fromFocal' && (
            <ArrowRight className={`${ARROW} rtl:-scale-x-100`} />
          )}
        </span>
        <span dir="auto" className="text-match-parent">
          {listedNames}
        </span>
      </span>
    </span>
  );
}
