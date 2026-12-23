import FeedbackDialog from '@codaco/fresco-ui/navigation/FeedbackDialog';
import {
  defineToolbarChild,
  ToolbarButton,
  type ToolbarButtonProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { appFeedbackSurvey } from '@codaco/shared-consts';
import { posthog, sendFeedbackEvent } from '~/analytics';

// Opening the form is usage, reported like the rest of Architect's. What
// someone writes and sends goes out anonymously, apart from that usage.
const survey = appFeedbackSurvey(
  (event, properties) => posthog.capture(event, properties),
  sendFeedbackEvent,
);

/** The toolbar button that opens the form for feedback about Architect. */
const FeedbackAction = defineToolbarChild(function FeedbackAction({
  ref,
}: {
  ref?: ToolbarButtonProps['ref'];
}) {
  return (
    <FeedbackDialog
      {...survey}
      renderTrigger={({ icon, label }) => (
        <ToolbarButton ref={ref} icon={icon} collapsible>
          {label}
        </ToolbarButton>
      )}
    />
  );
});

export default FeedbackAction;
