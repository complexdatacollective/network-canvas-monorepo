import { useEffect, useId, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useMediaQuery } from '~/hooks/useMediaQuery';
import type { BundledTemplate } from '~/templates';
import { cx } from '~/utils/cva';

import { exampleQuestion } from './exampleQuestion';
import FilterMatch from './FilterMatch';
import { publishTextEnd } from './publishTextEnd';
import StageList from './StageList';
import { templateDetails } from './templateDetails';
import TemplateName from './TemplateName';

const messages = defineMessages({
  exampleQuestion: {
    id: 'architect.home.templates.exampleQuestion',
    defaultMessage: 'Example question',
    description:
      'Small label above a question that is quoted from the interview, on an opened template on the start screen.',
  },
  stageCount: {
    id: 'architect.home.templates.stageCount',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description:
      'Badge on an opened template on the start screen. count is the number of stages (interview screens) in the template.',
  },
  closePreview: {
    id: 'architect.home.templates.closePreview',
    defaultMessage: 'Close the preview',
    description:
      'Name and tooltip of the button with a cross that closes an opened template on the start screen, so that all the templates are shown again.',
  },
  startFromTemplate: {
    id: 'architect.home.templates.useThisTemplate',
    defaultMessage: 'Use this template',
    description:
      'Button on an opened template on the start screen. It asks for a name, and then makes a new protocol from the template.',
  },
});

/** Matches the `laptop` breakpoint with the `short` variant. */
const SHORT_WALL = '(min-width: 1280px) and (max-height: 760px)';

type OpenTemplateProps = {
  template: BundledTemplate;
  /** Whether it matches the filter; null without a filter. */
  matches: boolean | null;
  onClose: () => void;
  onUse: () => void;
};

/** What a template contains, and the button that starts a protocol from it. */
const OpenTemplate = ({
  template,
  matches,
  onClose,
  onUse,
}: OpenTemplateProps) => {
  const intl = useAppIntl();
  const headingId = useId();
  const stagesId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // In a short window the question joins the description, which scrolls, so
  // that the name and the summary keep their room.
  const short = useMediaQuery(SHORT_WALL);
  const { protocol } = template;
  const details = templateDetails[template.id];
  const stageCount = intl.formatMessage(messages.stageCount, {
    count: protocol.stages.length,
  });
  const question =
    details && exampleQuestion(protocol, details.question, intl.locale);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const questionBlock = question && (
    <div
      className={cx(
        'flex flex-col gap-1',
        !short && 'paper-rises [animation-delay:.18s]',
      )}
    >
      <Paragraph intent="smallText" margin="none">
        {intl.formatMessage(messages.exampleQuestion)}
      </Paragraph>
      <Heading
        level={short ? 'label' : 'h4'}
        margin="none"
        render={<p />}
        lang={question.lang}
        dir={question.dir}
        className="text-match-parent"
      >
        {question.text}
      </Heading>
    </div>
  );

  return (
    <section
      aria-labelledby={headingId}
      className="laptop:relative laptop:grid laptop:h-full laptop:w-(--open-w) laptop:grid-cols-[minmax(0,1fr)_var(--sheet-w)] contents"
    >
      <div className="laptop:order-none laptop:px-[clamp(18px,3.4cqw,44px)] laptop:py-[clamp(16px,4cqh,40px)] order-1 px-5 pt-6 pb-8">
        <div
          ref={publishTextEnd}
          className="flex flex-col items-start gap-[clamp(10px,1.9vh,20px)]"
        >
          <div className="paper-name-opens">
            <Heading
              ref={heading}
              id={headingId}
              tabIndex={-1}
              level="h3"
              variant={short ? 'default' : 'subheading'}
              margin="none"
              lang="en"
              dir="auto"
              className="text-match-parent text-balance outline-none"
            >
              <TemplateName name={template.name} />
            </Heading>
            <FilterMatch matches={matches} />
          </div>
          <Paragraph
            margin="none"
            className="paper-rises text-balance [animation-delay:.12s]"
          >
            {details
              ? intl.formatMessage(details.summary)
              : template.description}
          </Paragraph>
          {!short && questionBlock}
        </div>
      </div>
      {/* No height of its own on the wall, so that a long list of stages scrolls
          in the sheet instead of making the card taller than the wall. */}
      <div className="paper-sheet-slides laptop:order-none laptop:h-0 laptop:min-h-full laptop:p-3.5 laptop:ps-0 order-3 px-3 pb-3">
        <Surface
          spacing="none"
          noContainer
          // On a low wall there is no row above the area that scrolls: the
          // cross is beside it, and the number of stages scrolls with the rest.
          className="low-wall:grid-rows-[minmax(0,1fr)_auto] grid h-full grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-y-2 py-3"
        >
          <div className="low-wall:hidden flex items-center ps-4">
            <Badge id={stagesId} tone="neutral" appearance="outline" size="lg">
              {stageCount}
            </Badge>
          </div>
          <CloseButton
            title={intl.formatMessage(messages.closePreview)}
            onClick={onClose}
            className="low-wall:col-start-2 low-wall:row-start-1 me-3"
          />
          <ScrollArea
            className="low-wall:col-span-1 low-wall:col-start-1 low-wall:row-start-1 col-span-2"
            aria-labelledby={stagesId}
            nameWhenScrollableOnly
            viewportClassName="flex flex-col gap-3 px-4"
            // Here the arrow keys scroll, instead of opening the next card.
            onKeyDown={(event) => {
              if (event.key.startsWith('Arrow')) event.stopPropagation();
            }}
          >
            <Badge
              tone="neutral"
              appearance="outline"
              size="lg"
              className="low-wall:inline-flex hidden shrink-0 self-start"
            >
              {stageCount}
            </Badge>
            {short && questionBlock}
            {details && (
              <Paragraph intent="smallText" margin="none">
                {intl.formatMessage(details.description)}
              </Paragraph>
            )}
            <StageList protocol={protocol} />
          </ScrollArea>
          <div className="col-span-2 px-4">
            {/* Its name takes two lines in some languages. */}
            <Button
              color="primary"
              onClick={onUse}
              className="h-auto min-h-12 w-full leading-tight whitespace-normal"
            >
              {intl.formatMessage(messages.startFromTemplate)}
            </Button>
          </div>
        </Surface>
      </div>
    </section>
  );
};

export default OpenTemplate;
