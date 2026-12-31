import { Globe } from 'lucide-react';
import { type ReactNode, useEffect, useId, useState } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { AppErrorMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import TextAreaField from '@codaco/fresco-ui/form/fields/TextArea';
import { springs } from '@codaco/fresco-ui/motion';
import { ProtocolCard } from '@codaco/fresco-ui/ProtocolCard';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { headingVariants } from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';

import {
  useEditorProtocol,
  useEditorReadOnly,
} from '../host/EditorHostProvider.tsx';
import PlaceLink from '../host/PlaceLink.tsx';
import countGraphemes from '../protocolFile/countGraphemes.ts';
import {
  PROTOCOL_NAME_MAX_LENGTH,
  protocolNameMessages,
} from '../protocolFile/protocolName.ts';
import { useNestedDraftRegistry } from '../stagePage/nestedDrafts.ts';
import { useLatest } from '../state/useLatest.ts';
import { useFieldCommits } from './useFieldCommits.ts';

const utilityMessages = defineMessages({
  ofCharactersRemaining: {
    id: 'protocolBuilder.detailsCard.ofCharactersRemaining',
    defaultMessage:
      '{remaining, number} of {maximum, number} characters remaining',
    description:
      'Counter below the protocol name field on the Stages page showing how many more characters can be typed. remaining is the number of characters still allowed; maximum is the longest allowed name.',
  },
  overTheCharacterLimit: {
    id: 'protocolBuilder.detailsCard.overTheCharacterLimit',
    defaultMessage:
      '{over, plural, one {# character over the {maximum, number} character limit} other {# characters over the {maximum, number} character limit}}',
    description:
      'Error below the protocol name field on the Stages page when the name is longer than allowed. over is how many characters too many; maximum is the longest allowed name.',
  },
});
const fieldMessages = defineMessages({
  name: {
    id: 'protocolBuilder.detailsFields.name',
    defaultMessage: 'Protocol name',
    description:
      'Label of the field for the name of the protocol, on the page with the details of a protocol.',
  },
  nameRequired: {
    id: 'protocolBuilder.detailsFields.nameRequired',
    defaultMessage: 'Protocol name is required',
    description:
      'Error below the field for the name of the protocol when the field is empty. The empty name is not saved.',
  },
  description: {
    id: 'protocolBuilder.detailsFields.description',
    defaultMessage: 'Description',
    description:
      'Label of the field for the description of the protocol, on the page with the details of a protocol.',
  },
});
const messages = defineMessages({
  stages: {
    id: 'protocolBuilder.detailsCard.stages',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description: 'Number of stages in the open protocol.',
  },
  requiresInternet: {
    id: 'protocolBuilder.detailsCard.requiresInternet',
    defaultMessage: 'Requires Internet',
    description:
      'Warning badge on the protocol card of the Stages page, shown when the protocol contains a Geospatial stage, which displays an online map, so the interview cannot be run offline.',
  },
  enterProtocolName: {
    id: 'protocolBuilder.detailsCard.enterProtocolName',
    defaultMessage: 'Enter protocol name...',
    description:
      'Placeholder inside the empty protocol name field on the protocol card of the Stages page.',
  },
  enterADescriptionForYourProtocol: {
    id: 'protocolBuilder.detailsCard.enterADescriptionForYourProtocol',
    defaultMessage: 'Enter a description for your protocol...',
    description:
      'Placeholder inside the empty protocol description field on the protocol card of the Stages page.',
  },
  node: {
    id: 'protocolBuilder.detailsCard.node',
    defaultMessage:
      '{nodeTypeCount, plural, one {# node type} other {# node types}}',
    description:
      'Count of node types in the codebook, shown on the protocol card of the Stages page. nodeTypeCount is the number of node types.',
  },
  edge: {
    id: 'protocolBuilder.detailsCard.edge',
    defaultMessage:
      '{edgeTypeCount, plural, one {# edge type} other {# edge types}}',
    description:
      'Count of edge types in the codebook, shown on the protocol card of the Stages page. edgeTypeCount is the number of edge types.',
  },
});

/**
 * Step the heading down as the name gets longer, mirroring interviewer's
 * DeckCard (`cardHeadingSizeClass`, #888) — which solved this for the card
 * this one is modelled on, and whose clamping was never copied across.
 *
 * The numbers are measured, not guessed. Against the real control (Nunito 900
 * on the fluid `text-*` scale) a name at the 100-grapheme limit wraps to:
 *
 *   tier        390px viewport (332px box)   768/1280px (710px box)
 *   text-4xl    5 lines                      4 lines
 *   text-2xl    5 lines                      3 lines
 *   text-xl     4 lines                      2 lines
 *   text-lg     3 lines                      2 lines
 *
 * so `text-lg` past 64 graphemes is what makes a name at the permitted maximum
 * fit the three-line bound below IN FULL at every supported width — the bound
 * and the cap have to be chosen together, or the product's own limit would
 * leave a quarter of a legal name hidden behind a scroll. Names up to 32
 * graphemes (the overwhelming majority) keep the untouched `page-heading` size.
 *
 * Three lines rather than four because the bound is what decides whether the
 * first stage stays on screen: at 1280x720 a four-line bound put the first
 * stage at y=726, six pixels below the fold. At three it lands at y=676.
 *
 * THE LIMIT OF THAT GUARANTEE, stated precisely because the tier table above
 * is measured on proportional scripts. It holds for Latin and for Arabic. It
 * does NOT hold for scripts whose glyphs are full-width — Chinese, Japanese,
 * Korean — or for emoji: 100 of those measure 6 lines in the 332px box at
 * phone width, so roughly half of a legal name sits outside the painted bound
 * (they fit at 768px and above). No further tier fixes it, and one was
 * considered: a full-width glyph is about 1em wide, so 100 of them need ~100em
 * of line length, and three lines of a 332px box only supply that at a font
 * size under 10px — illegible, and worse than scrolling. The textarea is the
 * reason this is acceptable rather than a truncation: unlike a clamped static
 * heading it exposes its whole value to assistive technology and to keyboard
 * navigation regardless of what is painted. This is a paint-time bound, not a
 * content bound.
 */
const protocolNameSizeClass = (graphemes: number) => {
  if (graphemes <= 32) return '';
  if (graphemes <= 64) return 'text-2xl';
  return 'text-lg';
};

/**
 * The allowance starts being painted and starts being announced at the same
 * count. One number drives both so the two channels cannot skew — a screen
 * reader hearing "20 of 100 characters remaining" at a count where the sighted
 * counter beside the control is still hidden is two different products.
 */
const ALLOWANCE_VISIBLE_FROM = 20;

/**
 * Announce the remaining allowance only as it crosses these thresholds. A live
 * region updated on every keystroke floods a screen reader (the throttling rule
 * in `developing-network-canvas-ui`), and the always-present description on the
 * control already carries the exact count for anyone who asks for it.
 */
const ANNOUNCE_THRESHOLDS = [ALLOWANCE_VISIBLE_FROM, 10, 5, 0];

const announceThresholdFor = (remaining: number) =>
  ANNOUNCE_THRESHOLDS.filter((threshold) => remaining <= threshold).pop() ??
  null;

/**
 * What the researcher is told beyond the running count: an edit the control
 * refused, or the allowance as it crosses an announcement threshold. Held apart
 * from the count so the count can stay exact on demand while the live region
 * only speaks at the thresholds — and carries `isRefusal` so the visible copy
 * can read as an error rather than as a statistic.
 */
type NameNotice = { graphemes: number; isRefusal: boolean };

const describeAllowance = (graphemes: number, intl: IntlShape) => {
  const remaining = PROTOCOL_NAME_MAX_LENGTH - graphemes;
  if (remaining >= 0) {
    return intl.formatMessage(utilityMessages.ofCharactersRemaining, {
      remaining: remaining,
      maximum: PROTOCOL_NAME_MAX_LENGTH,
    });
  }
  const over = -remaining;
  return intl.formatMessage(utilityMessages.overTheCharacterLimit, {
    over: over,
    maximum: PROTOCOL_NAME_MAX_LENGTH,
  });
};

/** Boxed, because plain destructive text has too little contrast here. */
const errorClass =
  'bg-destructive text-destructive-contrast w-fit rounded-sm px-2 py-0.5';

const EditFailure = ({ error }: { error: string | null }) =>
  error === null ? null : (
    <p role="alert" className={cx(errorClass, 'text-sm')}>
      <AppErrorMessage error={error} />
    </p>
  );

type ProtocolDetailsCardProps = Readonly<{
  /** Artwork behind the card's upper part. */
  background: ReactNode;
  /** What is said about the protocol, above its name. */
  status?: ReactNode;
  /** The links to the other pages of the protocol, at the foot of the card. */
  pages?: ReactNode;
  /** Whether the card grows into place, when motion is not reduced. */
  animateEntrance?: boolean;
}>;

/**
 * The name and description of the open protocol, which can be edited in place,
 * and what the protocol contains. Each is saved when its field loses focus.
 */
export default function ProtocolDetailsCard({
  background,
  status,
  pages,
  animateEntrance = false,
}: ProtocolDetailsCardProps) {
  const intl = useAppIntl();
  const readOnly = useEditorReadOnly();
  const protocol = useEditorProtocol();
  const { name } = protocol;
  const description = protocol.description ?? '';
  const shouldReduceMotion = usePrefersReducedMotion();
  const animate = !shouldReduceMotion && animateEntrance;

  const stageCount = protocol.stages.length;
  const nodeTypeCount = Object.keys(protocol.codebook.node ?? {}).length;
  const edgeTypeCount = Object.keys(protocol.codebook.edge ?? {}).length;

  // A Geospatial stage renders an online map, so a protocol containing one
  // can't be administered offline. Mirrors interviewer's DeckCard pill.
  const requiresInternet = protocol.stages.some(
    (stage) => stage.type === 'Geospatial',
  );

  const [localName, setLocalName] = useState(name);
  const nameGraphemes = countGraphemes(localName);
  const allowanceId = useId();

  const [notice, setNotice] = useState<NameNotice | null>(null);
  const noticeText =
    notice === null
      ? null
      : notice.isRefusal
        ? intl.formatMessage(protocolNameMessages.tooLong, {
            max: PROTOCOL_NAME_MAX_LENGTH,
          })
        : describeAllowance(notice.graphemes, intl);
  const [lastAnnouncedThreshold, setLastAnnouncedThreshold] = useState<
    number | null
  >(() =>
    announceThresholdFor(PROTOCOL_NAME_MAX_LENGTH - countGraphemes(name)),
  );

  const nameCommits = useFieldCommits(name, () => {
    setLocalName(name);
    // An external rename (undo, another surface) is not the researcher
    // typing, so it must not speak — but it does re-baseline which
    // threshold the next keystroke would be crossing.
    setLastAnnouncedThreshold(
      announceThresholdFor(PROTOCOL_NAME_MAX_LENGTH - countGraphemes(name)),
    );
    // A refusal left standing would accuse a name that never saw the refused
    // edit. A rename from this field does not come here, because
    // `resyncNameChannels` has already decided what stays on screen for it.
    setNotice(null);
  });

  const handleNameChange = (raw: string) => {
    // Schema 9 refuses a character that XML cannot store in a protocol's
    // name. They are invisible, so they are removed as they arrive, typed or
    // pasted, rather than refused.
    const next = stripXmlIllegalCharacters(raw.replace(/\n/g, ' '));
    const nextCount = countGraphemes(next);
    nameCommits.withdrawFailure();

    // Refuse only edits that push the count FURTHER past the limit. A name that
    // arrived over it (imported, or authored before this cap existed) stays
    // fully editable: every deletion is accepted, so the name is self-correcting
    // downward and nothing is ever silently truncated. A hard refusal rather
    // than soft validation because this control commits on blur with no submit
    // gate — a soft cap would leave uncommitted over-limit text on screen after
    // blur, the phantom-state class #1386 removed.
    if (nextCount > PROTOCOL_NAME_MAX_LENGTH && nextCount > nameGraphemes) {
      // Refusing in silence is the same defect in a different place: a
      // researcher who pastes a study title and watches nothing happen has been
      // told nothing at all. `isRefusal` is what paints it, so the refusal has
      // a visible channel and not only a screen-reader one.
      setNotice({
        graphemes: nextCount,
        isRefusal: true,
      });
      return;
    }

    setLocalName(next);

    const threshold = announceThresholdFor(
      PROTOCOL_NAME_MAX_LENGTH - nextCount,
    );
    if (threshold !== lastAnnouncedThreshold) {
      setLastAnnouncedThreshold(threshold);
      setNotice(
        threshold === null ? null : { graphemes: nextCount, isRefusal: false },
      );
      return;
    }

    // An accepted edit that crosses no threshold empties the region: it says
    // each message exactly once, and clears a refusal the researcher has since
    // resolved rather than leaving it to be read back later. Emptying a live
    // region announces nothing.
    setNotice(null);
  };

  /**
   * Blur changes the value without a keystroke — it trims, or rolls a blank
   * draft back — so everything ELSE derived from the name has to arrive at the
   * committed value with it. Resyncing only `localName` moves the phantom out
   * of the field and into the control's own description: the paragraph below
   * renders `notice` IN PREFERENCE to the live count and forces itself visible
   * whenever one exists, so a notice left on the phantom's reading has the
   * control's `aria-describedby` describing a name it does not hold.
   *
   * The baseline re-bases to the committed value's band, exactly as the
   * external-rename adoption above does. It decides what the NEXT keystroke
   * counts as a crossing, so a baseline stranded on the phantom's band
   * swallows the next genuine one in silence.
   *
   * The allowance notice is dropped rather than recomputed, because the only
   * announcement a blur could produce is one nobody should hear: trimming can
   * only shorten the name, and `announceThresholdFor` is monotonic in what
   * remains, so the committed band is always the same or LOOSER than the
   * phantom's — the message would always be "you have more room than I just
   * told you", spoken after focus has already left the control. Dropping it is
   * not a loss of information: the paragraph falls straight back to
   * `describeAllowance` of the committed count, which is the true reading, at
   * the visibility that count earns.
   *
   * A refusal survives, because it is not a measurement of the value. It says
   * an edit was rejected; the value never took those characters, and trimming
   * whitespace off what the researcher was left with does not make it untrue.
   * Clearing it here would delete the only visible evidence that a paste was
   * dropped, at the moment the researcher looks away. The next accepted
   * keystroke clears it, as it always has.
   *
   * Surviving this function is only half of it: when the blur also commits a
   * rename, the store hands `name` straight back, and a rename from elsewhere
   * resets these same channels. `useFieldCommits` tells the two apart, which
   * is what stops the field's own rename from undoing the decision made here.
   */
  const resyncNameChannels = (committed: string) => {
    setLastAnnouncedThreshold(
      announceThresholdFor(
        PROTOCOL_NAME_MAX_LENGTH - countGraphemes(committed),
      ),
    );
    setNotice((current) => (current?.isRefusal ? current : null));
  };

  const [localDescription, setLocalDescription] = useState(description);

  const descriptionCommits = useFieldCommits(description, () =>
    setLocalDescription(description),
  );

  // Demotion to read-only discards any uncommitted draft. The controls are
  // disabled, so nothing will commit it, and when editing returns the reloaded
  // protocol can carry the same name and description — leaving the
  // synchronisation above with no change to run on and the re-enabled fields
  // showing text that was never saved. Applied during render, like the name's
  // adoption, whenever read-only is entered or the stored values change while
  // it lasts.
  const [draftResetInputs, setDraftResetInputs] = useState({
    readOnly,
    name,
    description,
  });
  if (
    draftResetInputs.readOnly !== readOnly ||
    draftResetInputs.name !== name ||
    draftResetInputs.description !== description
  ) {
    setDraftResetInputs({ readOnly, name, description });
    if (readOnly) {
      setLocalName(name);
      setLocalDescription(description);
      nameCommits.forgetCommits();
      descriptionCommits.forgetCommits();
      setNotice(null);
      setLastAnnouncedThreshold(
        announceThresholdFor(PROTOCOL_NAME_MAX_LENGTH - countGraphemes(name)),
      );
    }
  }

  return (
    <ProtocolCard
      data-part="protocol-card"
      background={
        // The picture and what fades it into the card are one part, as large
        // as the card, but with nothing below where the picture is seen.
        <div
          data-part="protocol-picture"
          className="absolute inset-0 overflow-clip rounded-[inherit]"
        >
          <div className="absolute inset-x-0 top-0 h-1/2 overflow-clip">
            <div className="absolute inset-x-0 top-0 h-[200%]">
              {background}
              <div className="from-rich-black/25 via-platinum/50 to-platinum dark:via-surface/50 dark:to-surface absolute inset-0 bg-linear-to-b via-20% to-45%" />
            </div>
          </div>
        </div>
      }
      gradientClassName="hidden"
      initial={animate ? { scale: 0, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={springs.bouncy}
      className="dark:border-outline dark:bg-surface dark:text-surface-contrast mx-auto max-w-3xl shadow-xl"
    >
      <div className="relative z-10 flex flex-col gap-5 p-7">
        {/* Top controls row — reserves space above the heading (pushing the
            dark title clear of the gradient's dark top) and houses the
            requires-internet pill, mirroring interviewer's DeckCard. */}
        <div className="flex min-h-14 items-start justify-end gap-3">
          {status}
          {requiresInternet && (
            <Badge
              tone="warning"
              uppercase
              icon={<Globe className="size-4" />}
              className="whitespace-nowrap"
            >
              {intl.formatMessage(messages.requiresInternet)}
            </Badge>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {/* A textarea (not an input) so long names wrap onto multiple lines —
              the card's flexible height grows to fit. field-sizing-content
              auto-grows it; Enter commits (blurs) rather than inserting a
              newline, and newlines are stripped so the name stays single-line.

              `max-h-[3lh]` is the load-bearing bound. Under `field-sizing:
              content` the control's height is a pure function of the stored
              value's wrapped line count, so without a max-height ANY value can
              grow the card past the viewport and push the first stage below
              the fold — a 342-character name measured 703px tall inside a 720px
              viewport, with the first stage at y=1189. The bound is in
              `lh` so it is exactly three lines at every width and in every size
              tier, and it applies to values the cap never saw (imported or
              pre-cap names), which is what makes legacy protocols safe on load.
              `text-own-direction` lays the name out in the direction of its
              own first letter, so it reads and truncates from the correct
              end, and keeps it on the side the rest of the card is on
              whichever way it reads; empty, the placeholder keeps the
              interface's direction (`dir="auto"` counted it left to right). */}
          <textarea
            data-part="protocol-name"
            rows={1}
            className={headingVariants({
              level: 'h1',
              variant: 'page-heading',
              margin: 'none',
              className: cx(
                'focus-visible:ring-sea-green field-sizing-content w-full resize-none rounded-sm border-none bg-transparent p-0 font-black text-current outline-none placeholder:text-current/50 focus-visible:ring-2 focus-visible:outline-none',
                'text-own-direction max-h-[3lh] overflow-hidden wrap-break-word',
                // WebKit on iOS greys a disabled field's text through this
                // property rather than `color`, which would fade the title.
                'disabled:[-webkit-text-fill-color:currentColor]',
                protocolNameSizeClass(nameGraphemes),
              ),
            })}
            disabled={readOnly}
            value={localName}
            onChange={(e) => handleNameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              // A control that becomes disabled while focused can still blur
              // before the draft above is discarded; that blur must not commit.
              if (readOnly) {
                return;
              }
              const trimmed = localName.trim();
              if (!trimmed) {
                setLocalName(nameCommits.latest);
                resyncNameChannels(nameCommits.latest);
                nameCommits.withdrawFailure();
                return;
              }
              // Resync unconditionally, before the dispatch guard. A
              // whitespace-only edit trims back to the stored name, so the
              // guard below correctly declines to dispatch — but without this
              // the control would keep the untrimmed string, and everything
              // measured from it (the size tier, the remaining allowance, the
              // counter's visibility) would read off a value that was never
              // saved. When the value carries no surrounding whitespace this
              // is not a re-render at all — React bails out on an identical
              // state value — and when a real rename carries whitespace (the
              // `'  Blur commit  '` case in the tests) it is a genuine state
              // change that repaints the control with what was committed.
              setLocalName(trimmed);
              // The value is one of three channels the name feeds. The notice
              // and the announcement baseline are the other two, and a blur
              // that corrects only the first leaves them describing the
              // uncommitted string. See `resyncNameChannels`.
              resyncNameChannels(trimmed);
              // Clicking into the field and out again is not an edit, so it
              // does not dispatch one — the same guard the description field
              // below has always had. (The timeline refuses to record a change
              // that isn't one, so this is about not dispatching something
              // meaningless rather than about the history.)
              if (trimmed !== nameCommits.latest) {
                void nameCommits.commit(trimmed, {
                  type: 'setDetails',
                  name: trimmed,
                });
              } else {
                nameCommits.withdrawFailure();
              }
            }}
            placeholder={intl.formatMessage(messages.enterProtocolName)}
            aria-label={'Protocol name'}
            aria-describedby={allowanceId}
          />

          {/* One line, two jobs. It is ALWAYS in the accessibility tree as the
              control's description, so focusing the control states the limit
              (AC1's "communicate"). It is painted once the allowance is nearly
              spent — so a short name carries no chrome — and unconditionally
              whenever there is a notice, which is what gives a refused edit a
              visible channel: the control drops the keystrokes, and without
              this a sighted researcher pasting a long study title would see
              literally nothing happen. Mirrors fresco-ui's `FieldErrors`, which
              keeps one element mounted and toggles `sr-only` on it rather than
              mounting a message element on demand.

              Not itself a live region: its text changes on every keystroke, and
              `aria-describedby` is read on focus rather than on change. The
              announcing is the throttled region below.

              A refusal takes `FieldErrors`' boxed treatment rather than its
              plain `text-destructive` one, for the reason that component's own
              comment gives: plain destructive text is for the interview theme's
              dark ground. Measured on this card, tomato on platinum is 4.39:1 —
              under WCAG AA's 4.5:1 for text this size — while
              `destructive-contrast` on `destructive` is 4.94:1. */}
          <p
            id={allowanceId}
            className={cx(
              'font-monospace text-xs tracking-wide uppercase',
              notice?.isRefusal ? errorClass : 'text-current/70',
              !notice &&
                PROTOCOL_NAME_MAX_LENGTH - nameGraphemes >
                  ALLOWANCE_VISIBLE_FROM &&
                'sr-only',
            )}
          >
            {noticeText ?? describeAllowance(nameGraphemes, intl)}
          </p>

          <output aria-live="polite" className="sr-only">
            {noticeText ?? ''}
          </output>
          <EditFailure error={nameCommits.failure} />
        </div>

        <div data-part="protocol-details" className="flex flex-col gap-5">
          <TextAreaField
            aria-label={'Protocol description'}
            className="[&>textarea]:field-sizing-content [&>textarea]:max-h-52 [&>textarea]:min-h-24"
            placeholder={intl.formatMessage(
              messages.enterADescriptionForYourProtocol,
            )}
            disabled={readOnly}
            value={localDescription}
            onChange={(value) => {
              setLocalDescription(value ?? '');
              descriptionCommits.withdrawFailure();
            }}
            onBlur={() => {
              if (readOnly) return;
              const next = stripXmlIllegalCharacters(localDescription);
              setLocalDescription(next);
              if (next === descriptionCommits.latest) {
                descriptionCommits.withdrawFailure();
                return;
              }
              void descriptionCommits.commit(next, {
                type: 'setDetails',
                description: next,
              });
            }}
          />
          <EditFailure error={descriptionCommits.failure} />

          <div className="font-monospace flex flex-wrap items-center gap-2 text-xs tracking-wide text-current/70 uppercase">
            <span>
              {intl.formatMessage(messages.stages, { count: stageCount })}
            </span>
            <span aria-hidden>/</span>
            <PlaceLink place={{ page: 'codebook' }}>
              {intl.formatMessage(messages.node, {
                nodeTypeCount: nodeTypeCount,
              })}
            </PlaceLink>
            <span aria-hidden>/</span>
            <PlaceLink place={{ page: 'codebook' }}>
              {intl.formatMessage(messages.edge, {
                edgeTypeCount: edgeTypeCount,
              })}
            </PlaceLink>
          </div>
        </div>
      </div>
      {pages !== undefined && (
        <div className="bg-surface text-surface-contrast border-outline relative border-t px-7 py-6">
          {pages}
        </div>
      )}
    </ProtocolCard>
  );
}

/**
 * The name and description of the open protocol as fields with labels, for a
 * page that shows them as settings. Each is saved when its field loses focus.
 * A name that cannot be saved stays in its field with the reason, and counts
 * as unsaved work until it is corrected or discarded.
 */
export function ProtocolDetailsFields() {
  const intl = useAppIntl();
  const readOnly = useEditorReadOnly();
  const { name, description = '' } = useEditorProtocol();
  const { register, onDiscardAll } = useNestedDraftRegistry();

  const [localName, setLocalName] = useState(name);
  const nameCommits = useFieldCommits(name, () => setLocalName(name));
  const nextName = stripXmlIllegalCharacters(localName).trim();
  const length = countGraphemes(nextName);
  const nameError =
    length === 0
      ? intl.formatMessage(fieldMessages.nameRequired)
      : // A stored name can be too long, and can then be made shorter.
        length > PROTOCOL_NAME_MAX_LENGTH && length >= countGraphemes(name)
        ? intl.formatMessage(protocolNameMessages.tooLong, {
            max: PROTOCOL_NAME_MAX_LENGTH,
          })
        : null;

  const [localDescription, setLocalDescription] = useState(description);
  const descriptionCommits = useFieldCommits(description, () =>
    setLocalDescription(description),
  );
  const nextDescription = stripXmlIllegalCharacters(localDescription);

  const nameChanged = nextName !== nameCommits.latest;
  const descriptionChanged = nextDescription !== descriptionCommits.latest;

  const reset = () => {
    setLocalName(name);
    setLocalDescription(description);
    nameCommits.forgetCommits();
    descriptionCommits.forgetCommits();
    nameCommits.clearFailure();
    descriptionCommits.clearFailure();
  };
  // What was typed cannot be saved any more, and must not come back later.
  if (readOnly && (localName !== name || localDescription !== description)) {
    reset();
  }

  const isUnsaved = useLatest(nameChanged || descriptionChanged);
  const latestDiscard = useLatest(() => {
    nameCommits.abandonCommits();
    descriptionCommits.abandonCommits();
    reset();
  });
  useEffect(() => register(isUnsaved), [register, isUnsaved]);
  useEffect(
    () => onDiscardAll(() => latestDiscard()()),
    [onDiscardAll, latestDiscard],
  );

  const saveName = () => {
    if (readOnly || (nameChanged && nameError !== null)) return;
    setLocalName(nextName);
    if (!nameChanged) {
      nameCommits.withdrawFailure();
      return;
    }
    void nameCommits.commit(nextName, { type: 'setDetails', name: nextName });
  };
  const saveDescription = () => {
    if (readOnly) return;
    setLocalDescription(nextDescription);
    if (!descriptionChanged) {
      descriptionCommits.withdrawFailure();
      return;
    }
    void descriptionCommits.commit(nextDescription, {
      type: 'setDetails',
      description: nextDescription,
    });
  };

  return (
    <>
      <UnconnectedField
        name="name"
        label={intl.formatMessage(fieldMessages.name)}
        component={InputField}
        required
        readOnly={readOnly}
        value={localName}
        onChange={(value) => {
          setLocalName(value ?? '');
          nameCommits.withdrawFailure();
        }}
        onBlur={saveName}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            saveName();
          }
        }}
        aria-invalid={nameChanged && nameError !== null}
        errors={nameChanged && nameError !== null ? [nameError] : []}
        showErrors={nameChanged && nameError !== null}
      />
      <EditFailure error={nameCommits.failure} />
      <UnconnectedField
        name="description"
        label={intl.formatMessage(fieldMessages.description)}
        component={TextAreaField}
        rows={4}
        readOnly={readOnly}
        value={localDescription}
        onChange={(value) => {
          setLocalDescription(value ?? '');
          descriptionCommits.withdrawFailure();
        }}
        onBlur={saveDescription}
      />
      <EditFailure error={descriptionCommits.failure} />
    </>
  );
}
