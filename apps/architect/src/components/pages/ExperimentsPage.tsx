import { useId } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Toggle from '@codaco/fresco-ui/Toggle';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  useEditorHost,
  useEditorProtocol,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import PageHeading from '@codaco/protocol-builder/pageHeading/PageHeading';
import {
  renderForum,
  renderVersioning,
  reviewFeatureMessages,
  useReviewFeatureSwitch,
} from '@codaco/protocol-builder/review/reviewFeature';
import ReviewSparklesIcon from '@codaco/protocol-builder/review/ReviewSparklesIcon';
import { pageInsetClasses } from '~/components/ProjectNav/pageInset';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';

const ExperimentsPage = () => {
  const intl = useAppIntl();
  const { edit } = useEditorHost();
  const protocol = useEditorProtocol((open) => open);
  const headingId = useId();
  const readOnly = useProtocolAccessMode() === 'read-only';
  // The host refuses the change of a tab that does not own the protocol, which
  // another tab can take while the question is open. The page then says why.
  const change = useReviewFeatureSwitch(protocol, async (enabled) => {
    await edit({
      type: enabled ? 'enableProtocolReview' : 'disableProtocolReview',
    });
  });

  return (
    <div className={pageInsetClasses}>
      <PageHeading
        title={intl.formatMessage(reviewFeatureMessages.title)}
        description={intl.formatMessage(reviewFeatureMessages.description, {
          forum: renderForum,
        })}
      />
      <div className="mx-auto mb-10 flex w-full max-w-4xl flex-col gap-6">
        <Alert variant="info" className="my-0">
          <AlertDescription>
            {intl.formatMessage(reviewFeatureMessages.notice, {
              versioning: renderVersioning,
            })}
          </AlertDescription>
        </Alert>
        <Surface spacing="lg" className="flex items-start gap-6">
          <ReviewSparklesIcon
            className="mt-1 size-8 shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <Heading level="h2" id={headingId}>
              {intl.formatMessage(reviewFeatureMessages.reviewTitle)}
            </Heading>
            <Paragraph margin="none">
              {intl.formatMessage(reviewFeatureMessages.reviewDescription)}
            </Paragraph>
          </div>
          <Toggle
            aria-labelledby={headingId}
            checked={protocol.experiments?.protocolReview !== undefined}
            disabled={readOnly}
            onCheckedChange={change}
            className="mt-1 shrink-0"
          />
        </Surface>
        <Paragraph margin="none" emphasis="muted">
          {intl.formatMessage(reviewFeatureMessages.noOthers)}
        </Paragraph>
      </div>
    </div>
  );
};

export default ExperimentsPage;
