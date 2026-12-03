import { type CSSProperties, useSyncExternalStore } from 'react';

import FeedbackDialog from '@codaco/fresco-ui/navigation/FeedbackDialog';
import { appFeedbackSurvey } from '@codaco/shared-consts';
import { posthog, sendFeedbackEvent } from '~/analytics';
import { usePublishedBlockHeight } from '~/hooks/usePublishedBlockHeight';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';
import { FLOATING_FEEDBACK_WIDTH_VARIABLE } from '~/utils/floatingFeedbackWidth';

// Opening the form is usage, reported like the rest of Architect's. What
// someone writes and sends goes out anonymously, apart from that usage.
const survey = appFeedbackSurvey(
  (event, properties) => posthog.capture(event, properties),
  sendFeedbackEvent,
);

const ownWidth = (element: HTMLElement): number =>
  element.getBoundingClientRect().width;

// Below the tablet-landscape breakpoint the action toolbar needs the whole
// width of the window, so the button sits above the toolbar instead of beside
// it, and keeps only its icon, named in a tooltip, to cover less of the page.
// Where there is no `matchMedia` (a test document), it keeps its label.
const WIDE_QUERY = '(min-width: 1024px)';
const wideQuery = () =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia(WIDE_QUERY)
    : undefined;
const subscribeToWidth = (onChange: () => void) => {
  const query = wideQuery();
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
};
const isWide = () => wideQuery()?.matches ?? true;

// The offset that puts the button 0.5rem above the action toolbar, the gap the
// toolbar leaves beside the button on wider screens. The toolbar publishes how
// far up the window it reaches only while it is drawn; with no toolbar the
// fallback gives the button its usual offset, that of `bottom-5`.
const ABOVE_THE_TOOLBAR: CSSProperties & {
  '--floating-feedback-bottom': string;
} = {
  '--floating-feedback-bottom': `calc(var(${ACTION_TOOLBAR_REACH_VARIABLE}, 0.75rem) + 0.5rem)`,
};

/** Feedback about Architect, floating in the bottom corner at the start edge. */
export default function FloatingFeedback() {
  const wide = useSyncExternalStore(subscribeToWidth, isWide);
  const corner = usePublishedBlockHeight<HTMLDivElement>(
    FLOATING_FEEDBACK_WIDTH_VARIABLE,
    ownWidth,
  );

  return (
    <div
      ref={corner}
      className="phone-landscape:inset-s-6 max-tablet-landscape:bottom-(--floating-feedback-bottom) pointer-events-none fixed inset-s-4 bottom-5 z-20 print:hidden"
      style={ABOVE_THE_TOOLBAR}
    >
      <FeedbackDialog
        {...survey}
        display={wide ? 'label' : 'icon'}
        variant="default"
        color="info"
        size="md"
        className="elevation-medium pointer-events-auto"
      />
    </div>
  );
}
