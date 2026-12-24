'use client';

import { TriangleAlert } from 'lucide-react';
import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEventHandler,
  type ReactNode,
  useCallback,
  useId,
} from 'react';

import Node, {
  NODE_UNAVAILABLE_CLASS,
  type NodeColorSequence,
  type NodeShapeProp,
} from '@codaco/fresco-ui/Node';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { withoutSoftHyphens } from '../generatedLabels';
import type { Person } from '../model';
import { EDGE_WIDTH } from '../pedigree-layout/layoutDimensions';
import type { ReproductiveRole } from '../reproductiveRoles';

type PersonNodeProps = {
  person: Person;
  /** Their node type's Label, as shown in their symbol, which may be
   * blank. */
  label: string;
  /** The words that name them alone, read out for their symbol: their Label
   * (or, where it is blank, their name or how they are related), told apart
   * from anyone else's it matches. The participant is always "You". Defaults
   * to the Label. */
  accessibleName?: string;
  color: NodeColorSequence;
  /** From the person type's shape in the codebook, which may follow one of
   * their attributes. */
  shape: NodeShapeProp;
  /** Their details are open in the side panel; or, answering a nomination
   * prompt, it applies to them. */
  selected: boolean;
  /** Nothing can be done with them for now: the wording is being asked, or
   * the tool in use cannot pair them with the person chosen first. */
  disabled?: boolean;
  /** They are shown unavailable but stay reachable (a nomination prompt
   * that cannot apply to them): they are drawn as disabled. */
  unavailable?: boolean;
  /** One of the two people being connected with the connect tool. */
  linking: boolean;
  /** Adopted: drawn within brackets, as pedigree nomenclature has it. */
  adopted: boolean;
  /** Their roles in others' conception or birth, read out as their
   * symbol's description. Nothing is drawn for them. */
  reproductiveRoles?: readonly ReproductiveRole[];

  hasMissingDetails: boolean;
  onActivate: () => void;
  /** 0 for the family's single tab stop, -1 for everyone else. */
  tabIndex: number;
  /** Focus has moved onto the person or into their add menu. */
  onFocus: (event: FocusEvent) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onPointerEnter: PointerEventHandler;
  onPointerLeave: PointerEventHandler;
  onPointerDown: PointerEventHandler;
  /** Told the person's symbol element once it is in the page, and `null`
   * once it has gone. */
  onNodeElement?: (personId: string, element: HTMLButtonElement | null) => void;
  /** Rendered after the symbol, inside its positioning box (the add menu). */
  children?: ReactNode;
};

/**
 * One family member: their pedigree symbol showing their node type's Label, and
 * a warning when required details are missing.
 */
// Read out with the person's symbol; in lower case, to sit inside a sentence.
const REPRODUCTIVE_ROLE_NAMES: Record<ReproductiveRole, string> = {
  donor: 'egg or sperm donor',
  traditionalSurrogate: 'egg donor who carried the pregnancy',
  gestationalCarrier: 'surrogate',
};

export default function PersonNode({
  person,
  label,
  accessibleName = label,
  color,
  shape,
  selected,
  disabled = false,
  unavailable,
  linking,
  adopted,
  reproductiveRoles = [],
  hasMissingDetails,
  onActivate,
  tabIndex,
  onFocus,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onNodeElement,
  children,
}: PersonNodeProps) {
  const rolesId = useId();
  const adoptedId = useId();
  const missingId = useId();
  const hasRoles = reproductiveRoles.length > 0;
  // Stable for the person, so the element is reported when it mounts and
  // unmounts rather than on every render.
  const personId = person.id;
  const nodeRef = useCallback(
    (element: HTMLButtonElement | null) => onNodeElement?.(personId, element),
    [onNodeElement, personId],
  );
  // The symbol is named by the accessible name alone; what else is known about
  // the person, drawn around the symbol, describes it.
  const describedBy = [
    adopted ? adoptedId : undefined,
    hasMissingDetails ? missingId : undefined,
    hasRoles ? rolesId : undefined,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      // Part of the family drawing, which is the same way round in every
      // language: the right-to-left mirror check leaves it out.
      data-direction-exempt
      className="relative flex size-full items-center justify-center"
      data-testid="pedigree-person"
      data-person-id={person.id}
      onFocus={onFocus}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
    >
      {adopted &&
        (['left', 'right'] as const).map((side) => (
          <span
            key={side}
            aria-hidden
            className={cx(
              'border-text pointer-events-none absolute -inset-y-2 w-3 border-solid',
              // oxlint-disable-next-line tailwindcss/enforce-logical -- a pair of brackets, one on each side of the symbol
              side === 'left' ? '-left-4' : '-right-4',
            )}
            style={{
              borderTopWidth: EDGE_WIDTH,
              borderBottomWidth: EDGE_WIDTH,
              borderLeftWidth: side === 'left' ? EDGE_WIDTH : 0,
              borderRightWidth: side === 'right' ? EDGE_WIDTH : 0,
            }}
          />
        ))}
      <Node
        ref={nodeRef}
        size="sm"
        shape={shape}
        color={color}
        label={label}
        ariaLabel={person.isEgo ? 'You' : withoutSoftHyphens(accessibleName)}
        aria-describedby={describedBy || undefined}
        aria-disabled={unavailable || undefined}
        // Drawn as Node draws a disabled symbol, but still focusable.
        className={unavailable ? NODE_UNAVAILABLE_CLASS : undefined}
        style={unavailable ? { cursor: 'not-allowed' } : undefined}
        selected={selected}
        disabled={disabled}
        linking={linking}
        onClick={onActivate}
        tabIndex={tabIndex}
        onKeyDown={onKeyDown}
      />
      {adopted && (
        <span id={adoptedId} hidden lang="en">
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
          {'Adopted.'}
        </span>
      )}
      {hasMissingDetails && (
        <span id={missingId} hidden lang="en">
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
          {'Some details are missing.'}
        </span>
      )}
      {hasRoles && (
        <span id={rolesId} hidden lang="en">
          {new Intl.ListFormat('en', { type: 'conjunction' }).format(
            reproductiveRoles.map((role) => REPRODUCTIVE_ROLE_NAMES[role]),
          )}
        </span>
      )}
      {/* Centred on the symbol's corner, clear of the label inside it. */}
      {hasMissingDetails && (
        // The person's accessible name says that details are missing.
        <span
          aria-hidden
          data-missing-details-badge
          // oxlint-disable-next-line tailwindcss/enforce-logical -- a family tree is drawn the same way in every language, and so is what marks its symbols
          className="bg-warning text-warning-contrast elevation-low absolute top-0 right-0 flex size-8 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
        >
          <TriangleAlert className="size-5" aria-hidden />
        </span>
      )}
      {children}
    </div>
  );
}
