import type { ReactNode } from 'react';

import { cva, cx } from '@codaco/fresco-ui/utils/cva';
import type { VariableType } from '@codaco/protocol-validation';

import { isVariableType, type RuleAttributeType } from '../rules/operators.ts';

/**
 * One attribute, drawn as its name beside the colour and mark of the kind of
 * value it holds.
 *
 * The one pill for an attribute everywhere the builder shows one: the
 * attribute pickers, the tab of a form's field block, rule summaries,
 * Architect's codebook, and inline in researcher text, where it stands for the
 * value the interview shows. The kind decides what can be asked about an
 * attribute and what a rule can compare it against, so a list of three dozen
 * attributes is unreadable without it.
 *
 * Two renderers share one class builder: `VariablePill` for React, and
 * `variablePillSpec` for ProseMirror, whose inline node draws a DOM
 * specification rather than a React tree (fresco-ui's editor takes the
 * specification from its consumer, because the mapping from a kind of value
 * to a colour and a mark is protocol vocabulary that fresco-ui does not know).
 *
 * The mark is decorative. Where the pill renders inside a `role="option"`, the
 * row's accessible name has to be the attribute's own name, so the kind is
 * said in words by whoever renders the pill (the picker describes each row
 * with it), or, where nothing else says it, by `describeKind`.
 *
 * A layout of the codebook is not an attribute, but the layout picker and a
 * rule about a node's position name one with the same pill, in a mark of its
 * own (`'layout'`). A dynamic attribute has the colour and mark of its own
 * type, inside a border and a glow that turn slowly (`dynamic`). A contextual
 * attribute has those of its type too, and a small frame around a dot after its
 * name (`contextual`).
 */
export type VariablePillKind =
  | RuleAttributeType
  | 'function'
  /** The Label of a node, which looks like an attribute of type Text. */
  | 'label';

/**
 * `inline` sits in a line of text and keeps its baseline; `sm` is for a field
 * block's corner and rule summaries; `md` for the pickers; `lg` for
 * Architect's codebook and printable summary.
 */
export type VariablePillSize = 'inline' | 'sm' | 'md' | 'lg';

export type VariablePillProps = Readonly<{
  /**
   * What the pill shows: the attribute's name (never translated),
   * a function with its parameters ("First letters (nickname, 1)"), or the name
   * of an interview value such as "Interview ID".
   */
  name: string;
  /**
   * The kind of value. Absent for a row that stands for something other than
   * an attribute (a create sentinel, "Choose an attribute"), which takes the
   * neutral charcoal accent and a question mark, neither of which claims a
   * kind.
   */
  kind?: VariablePillKind;
  /**
   * Whether the attribute is a dynamic one: a value that the codebook defines
   * from other values. `kind` is its type.
   */
  dynamic?: boolean;
  /**
   * Whether the attribute is a contextual one: a value that Network Canvas
   * supplies, about a node, about the interview or for one built-in wording.
   * `kind` is its type.
   */
  contextual?: boolean;
  /**
   * Whether the codebook no longer describes this attribute. A reference that
   * still names one has to be read back (the researcher cannot repair what the
   * editor will not show), so the pill is drawn in the destructive accent:
   * not knowing the kind and the attribute being gone are different facts,
   * and only the second is something to fix.
   */
  missing?: boolean;
  /** Defaults to `lg`. */
  size?: VariablePillSize;
  /**
   * A dashed outline with no fill, for a field block whose attribute has not
   * been chosen yet.
   */
  dashed?: boolean;
  /**
   * Continues a name that is longer than its line on another line inside the
   * pill, where the whole name has to be read (a rule), rather than cutting it
   * short. Only for `sm`.
   */
  wraps?: boolean;
  /**
   * The name as it is drawn, where a part of it has a mark of its own (a node
   * type that a function names). It says the same as `name`.
   */
  drawnName?: ReactNode;
  /**
   * Adds a visually hidden statement of the kind, in English, for screen
   * readers, where nothing else says it (an inline pill in text). Leave it off
   * where the pill names a list row: that row's name has to be the attribute's
   * own name.
   */
  describeKind?: boolean;
  /**
   * The language of the name, for a name in the interface's own words (an
   * interview value such as "Today’s date", or a contextual attribute of
   * wording that Network Canvas supplies). Absent for a name someone wrote, such as an
   * attribute's, which has no language the editor knows.
   */
  lang?: string;
  /** The direction of the name; by default, its own (`auto`). */
  dir?: 'ltr' | 'rtl' | 'auto';
  /**
   * What the attribute is, on a line of its own under the pill: what a
   * function does, or the researcher's description of a dynamic attribute.
   * Not drawn for an `inline` pill, whose line of text has no room for it.
   */
  description?: string | undefined;
  /** The id of the description, for a control that is described by it. */
  descriptionId?: string;
  className?: string;
}>;

/**
 * The mark of a function: Lucide's "square-function" (ISC licence), drawn in
 * white, as the other marks are. Written here as a data URL, so that the pill
 * needs no file of its own for it.
 */
const FUNCTION_ICON_URL = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 17c2 0 2.8-1 2.8-2.8V10c0-2 1-3.3 3.2-3"/><path d="M9 11.2h5.7"/></svg>',
)}`;

const TEXT_ICON_URL = new URL('./icons/text-variable.svg', import.meta.url)
  .href;

/**
 * Where each mark is served from.
 *
 * `new URL(specifier, import.meta.url)` rather than an `import` of the file,
 * because this package's source is compiled inside each consumer's own
 * program: an `import` of a `.svg` needs an ambient module declaration that
 * the consumer's TypeScript program would have to supply, while this form is
 * a plain string expression that every bundler in the workspace rewrites.
 */
const ICON_URLS = {
  boolean: new URL('./icons/boolean-variable.svg', import.meta.url).href,
  categorical: new URL('./icons/categorical-variable.svg', import.meta.url)
    .href,
  datetime: new URL('./icons/date-variable.svg', import.meta.url).href,
  layout: new URL('./icons/layout-variable.svg', import.meta.url).href,
  location: new URL('./icons/location-variable.svg', import.meta.url).href,
  number: new URL('./icons/number-variable.svg', import.meta.url).href,
  ordinal: new URL('./icons/ordinal-variable.svg', import.meta.url).href,
  scalar: new URL('./icons/scalar-variable.svg', import.meta.url).href,
  text: TEXT_ICON_URL,
  label: TEXT_ICON_URL,
  function: FUNCTION_ICON_URL,
} as const satisfies Record<VariablePillKind, string>;

const DEFAULT_ICON_URL = new URL(
  './icons/default-variable.svg',
  import.meta.url,
).href;

/**
 * The accent of each kind, set once as a custom property on the root and read
 * by both the ring around the pill and the panel behind its mark. Written as
 * whole class strings so that the stylesheet contains every one of them.
 */
const ACCENT_CLASSES = {
  boolean: '[--variable-pill-accent:oklch(var(--neon-carrot))]',
  categorical: '[--variable-pill-accent:oklch(var(--mustard))]',
  datetime: '[--variable-pill-accent:oklch(var(--tomato))]',
  layout: '[--variable-pill-accent:oklch(var(--purple-pizazz))]',
  location: '[--variable-pill-accent:oklch(var(--slate-blue--dark))]',
  number: '[--variable-pill-accent:oklch(var(--paradise-pink))]',
  ordinal: '[--variable-pill-accent:oklch(var(--sea-green))]',
  scalar: '[--variable-pill-accent:oklch(var(--kiwi))]',
  text: '[--variable-pill-accent:oklch(var(--cerulean-blue))]',
  label: '[--variable-pill-accent:oklch(var(--cerulean-blue))]',
  function: '[--variable-pill-accent:oklch(var(--sea-serpent))]',
} as const satisfies Record<VariablePillKind, string>;

/**
 * The border and glow of a dynamic attribute: one gradient that turns slowly
 * around the pill, drawn by the root as its border and, blurred, by a
 * pseudo-element as the light around it. The gradient is a custom property of
 * the root, which alone is animated: the pseudo-element inherits it with the
 * angle filled in, so that the two always turn together. `isolate` keeps the
 * glow behind the pill's surface and in front of what the pill sits on. With
 * reduced motion the gradient stands still.
 */
const DYNAMIC_GLOW_CLASS = cx(
  '[--variable-pill-gradient:conic-gradient(from_var(--text-glow-angle)_in_oklab,oklch(var(--purple-pizazz)),oklch(var(--cerulean-blue)),oklch(var(--sea-serpent)),oklch(var(--neon-coral)),oklch(var(--purple-pizazz)))]',
  'animate-text-glow relative isolate bg-(image:--variable-pill-gradient) [animation-duration:10s]',
  "before:pointer-events-none before:absolute before:-z-1 before:rounded-[inherit] before:bg-(image:--variable-pill-gradient) before:content-[''] print:before:hidden",
);

const NEUTRAL_ACCENT_CLASS =
  '[--variable-pill-accent:oklch(var(--charcoal))] [[data-theme=dark]_&:not([data-theme=light]_*)]:[--variable-pill-accent:var(--neutral)]';
const MISSING_ACCENT_CLASS = '[--variable-pill-accent:var(--destructive)]';

/**
 * The kind of a stored type, for a caller that holds the type as a plain
 * string (Architect's codebook): one of the protocol's types, or nothing.
 */
export const variablePillKindOf = (
  type: string | undefined,
): VariableType | undefined => (isVariableType(type) ? type : undefined);

/**
 * English names of the kinds, for screen-reader text, which stays English in
 * every language. Written out rather than read from the codebook editor's
 * message descriptors: an app build compiles a descriptor's `defaultMessage`
 * to an AST, so reading it there yields no string. The attribute types match
 * the English of `codebook/variableTypeLabels.ts`.
 */
const ENGLISH_KIND_NAMES = {
  text: 'Text',
  number: 'Number',
  boolean: 'Boolean',
  ordinal: 'Ordinal',
  categorical: 'Categorical',
  scalar: 'Scalar',
  datetime: 'Date',
  layout: 'Layout',
  location: 'Location',
  label: 'Label',
  function: 'Function',
} as const satisfies Record<VariablePillKind, string>;

/** The English name of a kind, for screen-reader text. */
export const variableKindEnglishName = (kind: VariablePillKind): string =>
  ENGLISH_KIND_NAMES[kind];

/**
 * The kind of value a pill stands for, said in English for a screen reader
 * after its name: what `describeKind` adds to the name that the pill already
 * shows. Undefined for a pill that claims no kind.
 */
const variablePillKindDescription = ({
  kind,
  dynamic = false,
  contextual = false,
  missing = false,
}: Pick<VariablePillProps, 'kind' | 'dynamic' | 'contextual' | 'missing'>):
  | string
  | undefined => {
  if (missing && kind === 'function') {
    return '(function whose parameters are no longer in the protocol)';
  }
  if (missing) return '(attribute is no longer in the codebook)';
  if (kind === undefined) return undefined;
  if (kind === 'layout') return '(layout)';
  if (kind === 'function') return '(function)';
  if (kind === 'label') return '(label)';
  if (dynamic) {
    return `(dynamic attribute, type: ${ENGLISH_KIND_NAMES[kind]})`;
  }
  if (contextual) {
    return `(contextual attribute, type: ${ENGLISH_KIND_NAMES[kind]})`;
  }
  return `(attribute type: ${ENGLISH_KIND_NAMES[kind]})`;
};

/**
 * The pill said in words, in English, for a screen reader: its name and its
 * kind, for a caller that labels the pill itself (a rule summary).
 */
export const variablePillDescription = ({
  name,
  ...pill
}: Pick<
  VariablePillProps,
  'name' | 'kind' | 'dynamic' | 'contextual' | 'missing'
>): string => {
  const described = variablePillKindDescription(pill);
  return described === undefined ? name : `${name} ${described}`;
};

type VariablePillClassNames = Readonly<{
  root: string;
  /** The surface behind the mark and the name. */
  body: string;
  mark: string;
  icon: string;
  name: string;
  /** The mark of a contextual attribute, after the name. */
  contextualMark: string;
}>;

/**
 * The classes of every part of the pill: the one source for the React pill,
 * and the ProseMirror specification.
 */
const variablePillClassNames = ({
  kind,
  dynamic = false,
  contextual = false,
  missing = false,
  size = 'lg',
  dashed = false,
  wraps = false,
  className,
}: Pick<
  VariablePillProps,
  | 'kind'
  | 'dynamic'
  | 'contextual'
  | 'missing'
  | 'size'
  | 'dashed'
  | 'wraps'
  | 'className'
>): VariablePillClassNames => {
  const inline = size === 'inline';
  const multiline = wraps && size === 'sm';
  const glows = dynamic && !missing && !dashed;
  let accent: string = NEUTRAL_ACCENT_CLASS;
  if (missing) accent = MISSING_ACCENT_CLASS;
  else if (kind !== undefined) accent = ACCENT_CLASSES[kind];

  return {
    root: cx(
      // `variable-pill` is the marker class that same-area cascades and the
      // end-to-end suite key on. `w-max` gives WebKit an explicit
      // max-content basis; `w-fit` collapsed to the ellipsis width in Safari.
      'variable-pill font-monospace inline-flex w-max max-w-full min-w-0 flex-nowrap rounded-full font-normal whitespace-nowrap',
      accent,
      dashed
        ? 'border-2 border-dashed border-current/30'
        : 'bg-(--variable-pill-accent)',
      !dashed && !inline && 'effect-shadow-sm',
      glows && DYNAMIC_GLOW_CLASS,
      glows &&
        (inline || size === 'sm'
          ? 'before:-inset-px before:opacity-35 before:blur-[3px]'
          : 'before:-inset-0.5 before:opacity-40 before:blur-sm'),
      size === 'lg' && 'h-12 p-0.5 text-base',
      size === 'md' && 'h-9 p-0.5 text-base',
      size === 'sm' && 'h-6.5 p-px align-middle text-sm',
      // Its ends stay as round as those of one line, however many it has.
      multiline && 'h-auto min-h-6.5 rounded-[0.8125rem]',
      // In a line of text: no height of its own, line-height 1 and the
      // baseline of its name, so the line it sits in keeps its height.
      inline && 'items-baseline p-px align-baseline text-[0.86em] leading-none',
      // Inside another pill's line (a value chosen for a function's
      // parameter, or a function given as one), whose height is its name's
      // alone: the padding of the root and of the name is taken back by
      // margins as large, so the pill takes no more height than its name and
      // the outer pill keeps the height of a pill without one.
      inline && 'in-[.variable-pill]:-my-[calc(1px+0.12em)]',
      // A thin edge of the surface colour around a pill in a line of text:
      // unseen on the surfaces where text usually sits, it keeps the pill's
      // accent ring and mark apart from a coloured background of the same
      // colour (a text attribute's blue on an info Alert).
      inline && !dashed && 'ring-surface ring-1',
      className,
    ),
    body: cx(
      'min-w-0 overflow-hidden rounded-[inherit]',
      dashed ? 'text-current/70 italic' : 'text-text bg-surface',
      inline ? 'inline-flex items-baseline' : 'grid h-full items-center',
      size === 'lg' &&
        (contextual
          ? 'grid-cols-[3rem_minmax(0,auto)_auto]'
          : 'grid-cols-[3rem_minmax(0,auto)]'),
      size === 'md' &&
        (contextual
          ? 'grid-cols-[2.25rem_minmax(0,auto)_auto]'
          : 'grid-cols-[2.25rem_minmax(0,auto)]'),
      size === 'sm' &&
        (contextual
          ? 'grid-cols-[1.5rem_minmax(0,auto)_auto]'
          : 'grid-cols-[1.5rem_minmax(0,auto)]'),
    ),
    mark: cx(
      'flex items-center justify-center self-stretch',
      dashed
        ? 'not-italic'
        : 'border-e border-white/25 bg-(--variable-pill-accent)',
      inline && 'inline-flex w-[1.6em] shrink-0',
    ),
    icon: cx(
      'block opacity-80',
      size === 'lg' && 'w-5',
      size === 'md' && 'w-4',
      size === 'sm' && 'w-3',
      inline && 'size-[0.85em]',
    ),
    name: cx(
      // A name that someone wrote reads in its own direction (`dir="auto"`),
      // on the interface's side of the pill (`text-match-parent`).
      'text-match-parent m-0 min-w-0 overflow-hidden break-keep text-ellipsis whitespace-nowrap',
      size === 'lg' && (contextual ? 'ps-6 pe-3' : 'px-6'),
      size === 'md' && (contextual ? 'ps-4 pe-2.5' : 'px-4'),
      size === 'sm' && (contextual ? 'ps-2.5 pe-1.5' : 'px-2.5'),
      multiline && 'py-0.5 leading-tight wrap-anywhere whitespace-normal',
      inline &&
        (contextual
          ? 'py-[0.12em] ps-[0.5em] pe-[0.35em]'
          : 'px-[0.5em] py-[0.12em]'),
    ),
    contextualMark: cx(
      'block shrink-0 fill-none stroke-current opacity-70',
      size === 'lg' && 'me-5 size-5 stroke-2',
      size === 'md' && 'me-3.5 size-4 stroke-2',
      size === 'sm' && 'me-2 size-3.5 stroke-[2.75]',
      // Centred on the line, whose baseline is that of the name.
      inline && 'me-[0.4em] size-[1em] self-center stroke-[2.75]',
    ),
  };
};

const iconUrlFor = (kind: VariablePillKind | undefined) =>
  kind === undefined ? DEFAULT_ICON_URL : ICON_URLS[kind];

/** The mark of a dashed pill: braces, in the text colour. */
const DASHED_MARK = '{ }';

/** The mark of a contextual attribute: the corners of a frame around a dot. */
const CONTEXTUAL_MARK = {
  viewBox: '0 0 24 24',
  frame:
    'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3',
  dot: { cx: '12', cy: '12', r: '3', class: 'fill-current stroke-none' },
} as const;

/** The mark of a contextual attribute, as a DOM specification. */
const contextualMarkSpec = (className: string): DomDrawing => [
  'http://www.w3.org/2000/svg svg',
  {
    'aria-hidden': 'true',
    'viewBox': CONTEXTUAL_MARK.viewBox,
    'class': className,
  },
  ['path', { d: CONTEXTUAL_MARK.frame }],
  ['circle', CONTEXTUAL_MARK.dot],
];

/** What the root says about itself to tests and the end-to-end suite. */
const rootAttributes = ({
  name,
  kind,
  dynamic,
  contextual,
  missing,
  size,
}: Pick<
  VariablePillProps,
  'name' | 'kind' | 'dynamic' | 'contextual' | 'missing' | 'size'
>) => ({
  'value': name,
  // The pill's own statement of the kind of value that it stands for: an
  // accent is not something a test can assert on without asserting a colour.
  ...(kind === undefined ? {} : { 'data-attribute-type': kind }),
  ...(dynamic === true ? { 'data-attribute-dynamic': '' } : {}),
  ...(contextual === true ? { 'data-attribute-contextual': '' } : {}),
  ...(missing === true ? { 'data-attribute-missing': '' } : {}),
  'data-variable-pill-size': size ?? 'lg',
});

/** The pill's mark and surface, with `children` in the name's place. */
function VariablePillBody({
  kind,
  contextual = false,
  missing,
  size,
  dashed = false,
  children,
}: Pick<
  VariablePillProps,
  'kind' | 'contextual' | 'missing' | 'size' | 'dashed'
> &
  Readonly<{ children: ReactNode }>) {
  const classes = variablePillClassNames({
    kind,
    contextual,
    missing,
    size,
    dashed,
  });
  return (
    <span className={classes.body}>
      <span aria-hidden className={classes.mark}>
        {dashed ? (
          DASHED_MARK
        ) : (
          <img className={classes.icon} src={iconUrlFor(kind)} alt="" />
        )}
      </span>
      {children}
      {contextual && (
        <svg
          aria-hidden
          viewBox={CONTEXTUAL_MARK.viewBox}
          className={classes.contextualMark}
        >
          <path d={CONTEXTUAL_MARK.frame} />
          <circle
            cx={CONTEXTUAL_MARK.dot.cx}
            cy={CONTEXTUAL_MARK.dot.cy}
            r={CONTEXTUAL_MARK.dot.r}
            className={CONTEXTUAL_MARK.dot.class}
          />
        </svg>
      )}
    </span>
  );
}

/**
 * What an attribute is, under its pill (`description`): for `VariablePill`,
 * and for a list or a control that draws the pill and this line itself.
 */
export function VariablePillDescription({
  children,
  className,
  ...props
}: Readonly<{
  'children': string;
  'id'?: string | undefined;
  'aria-hidden'?: boolean;
  'className'?: string;
}>) {
  return (
    <span
      {...props}
      dir="auto"
      className={cx(
        'text-match-parent min-w-0 ps-1 text-xs wrap-anywhere text-current/70',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** One attribute, drawn with React. */
export function VariablePill(props: VariablePillProps) {
  const {
    name,
    describeKind = false,
    lang,
    dir = 'auto',
    description,
    descriptionId,
    drawnName = name,
  } = props;
  const classes = variablePillClassNames(props);
  const kindDescription = describeKind
    ? variablePillKindDescription(props)
    : undefined;
  const pill = (
    <data className={classes.root} {...rootAttributes(props)}>
      <VariablePillBody {...props}>
        {/* oxlint-disable-next-line direction/typed-text-matches-parent -- the name class from `variablePillClassNames` contains `text-match-parent` */}
        <span dir={dir} lang={lang} className={classes.name}>
          {drawnName}
        </span>
      </VariablePillBody>
      {kindDescription !== undefined && (
        <span className="sr-only" lang="en">
          {` ${kindDescription}`}
        </span>
      )}
    </data>
  );
  if (description === undefined || props.size === 'inline') return pill;
  return (
    <span className="inline-flex max-w-full min-w-0 flex-col items-start gap-1">
      {pill}
      <VariablePillDescription id={descriptionId}>
        {description}
      </VariablePillDescription>
    </span>
  );
}

type DomAttributes = Readonly<Record<string, string>>;
/** An element whose children are text or attribute-only elements. */
type DomElement = readonly [
  tag: string,
  attributes: DomAttributes,
  ...children: (string | readonly [tag: string, attributes: DomAttributes])[],
];

/** A drawing, as an element of the SVG namespace with its shapes. */
type DomDrawing = readonly [
  tag: string,
  attributes: DomAttributes,
  ...shapes: (readonly [tag: string, attributes: DomAttributes])[],
];

/**
 * A ProseMirror DOM specification (a tag, its attributes, and its children),
 * as deep as the pill is. Structurally a `DOMOutputSpec`, written out here so
 * that this package does not depend on ProseMirror for a type.
 */
type VariablePillDomSpec = readonly [
  tag: string,
  attributes: DomAttributes,
  ...children: (
    | DomElement
    | readonly [
        tag: string,
        attributes: DomAttributes,
        ...(DomElement | DomDrawing)[],
      ]
  )[],
];

/**
 * The same pill as `VariablePill`, as a DOM specification for the rich text
 * editor's inline value node. The same element tree, classes and attributes.
 */
export const variablePillSpec = (
  props: VariablePillProps,
): VariablePillDomSpec => {
  const {
    name,
    kind,
    contextual = false,
    dashed = false,
    describeKind = false,
    lang,
    dir = 'auto',
  } = props;
  const classes = variablePillClassNames(props);
  const kindDescription = describeKind
    ? variablePillKindDescription(props)
    : undefined;
  const mark: DomElement = [
    'span',
    { 'aria-hidden': 'true', 'class': classes.mark },
    dashed
      ? DASHED_MARK
      : ['img', { class: classes.icon, src: iconUrlFor(kind), alt: '' }],
  ];
  const nameElement: DomElement = [
    'span',
    {
      dir,
      ...(lang !== undefined && { lang }),
      class: classes.name,
    },
    name,
  ];
  const body = [
    'span',
    { class: classes.body },
    mark,
    nameElement,
    ...(contextual ? [contextualMarkSpec(classes.contextualMark)] : []),
  ] as const;
  return [
    'data',
    { class: classes.root, ...rootAttributes(props) },
    body,
    ...(kindDescription === undefined
      ? []
      : [
          [
            'span',
            { class: 'sr-only', lang: 'en' },
            ` ${kindDescription}`,
          ] satisfies DomElement,
        ]),
  ];
};

/**
 * A pill whose name the rich text editor draws itself, as a DOM
 * specification with a content hole (`0`) in the name's place: a function's
 * pill, whose name contains the slots of its parameters. The name is not
 * cut short, and the focus ring of a slot shows outside it. In a place narrower
 * than the name, it continues on another line inside the pill, which grows with
 * it. In a line of text, the pill leaves room for the margins that the editor
 * puts beside it, so that it is not moved to a line below. In a form, or inside
 * another pill, nothing is beside it, and what it is in is as wide as the pill
 * itself: with room left there, every name would be broken.
 */
type VariablePillFrameSpec = readonly [
  tag: string,
  attributes: DomAttributes,
  body: readonly [
    tag: string,
    attributes: DomAttributes,
    mark: DomElement,
    name: readonly [tag: string, attributes: DomAttributes, hole: 0],
  ],
];

export const variablePillFrameSpec = (
  props: Omit<VariablePillProps, 'name' | 'dashed' | 'contextual'>,
): VariablePillFrameSpec => {
  const { kind } = props;
  const classes = variablePillClassNames(props);
  return [
    'data',
    {
      class: cx(
        classes.root,
        props.size === 'inline' &&
          'max-w-[calc(100%-0.25rem)] in-[.variable-pill]:max-w-full',
        props.size === 'md' && 'h-auto min-h-9',
      ),
      ...rootAttributes({ ...props, name: '' }),
    },
    [
      'span',
      {
        class: cx(
          classes.body,
          'overflow-visible',
          // The pill has only a least height, which the body stretches to
          // fill. A height of 100% would be that of the name alone, and the
          // pill's accent would show below it.
          props.size === 'md' && 'h-auto',
        ),
      },
      [
        'span',
        {
          'aria-hidden': 'true',
          // The body does not cut the mark to the pill's rounded end.
          'class': cx(classes.mark, 'rounded-s-full'),
        },
        ['img', { class: classes.icon, src: iconUrlFor(kind), alt: '' }],
      ],
      [
        'span',
        { class: cx(classes.name, 'overflow-visible whitespace-normal') },
        0,
      ],
    ],
  ];
};

/**
 * `sm` sits in a line of `text-sm` (the attribute picker's create row, the
 * group headings of the input control list); `lg` stands beside a name and a
 * one-line description (the type step of a new attribute). The icon is 0.6 of
 * the circle at both sizes.
 */
type VariableKindMarkSize = 'sm' | 'lg';

const kindMarkVariants = cva({
  base: 'inline-flex shrink-0 items-center justify-center rounded-full bg-(--variable-pill-accent)',
  variants: {
    size: {
      sm: 'size-5',
      lg: 'size-8',
    },
  },
  defaultVariants: { size: 'sm' },
});

const kindMarkIconVariants = cva({
  base: 'opacity-80',
  variants: {
    size: {
      sm: 'w-3',
      lg: 'w-5',
    },
  },
  defaultVariants: { size: 'sm' },
});

/**
 * The accent circle with a kind's mark, where a whole pill would be too much:
 * the attribute picker's create row names the type that a new attribute will
 * have with it, and the type step of a new attribute marks each type with it.
 * Decorative: whoever renders it says the kind in words.
 */
export function VariableKindMark({
  kind,
  size = 'sm',
  className,
}: Readonly<{
  kind: VariablePillKind;
  /** Defaults to `sm`. */
  size?: VariableKindMarkSize;
  className?: string;
}>) {
  return (
    <span
      aria-hidden
      data-variable-kind-mark={kind}
      data-size={size}
      className={cx(
        kindMarkVariants({ size }),
        ACCENT_CLASSES[kind],
        className,
      )}
    >
      <img
        className={kindMarkIconVariants({ size })}
        src={ICON_URLS[kind]}
        alt=""
      />
    </span>
  );
}
