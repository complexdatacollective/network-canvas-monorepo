import { motion, useIsPresent, type Variants } from 'motion/react';
import { useEffect, useId, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { reduced, springs, stagger } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { BundledTemplate } from '~/templates';

import { exampleQuestion } from './exampleQuestion';
import FilterMatch from './FilterMatch';
import { publishOpenTextEnd, publishQuestionEnd } from './publishTextEnd';
import { templateDetails } from './templateDetails';
import TemplateName from './TemplateName';
import { TEXT_LEAVES } from './textLeaves';

const messages = defineMessages({
  exampleQuestion: {
    id: 'architect.home.templates.exampleQuestion',
    defaultMessage: 'Example question',
    description:
      'Small label above a question that is quoted from the interview, on an opened template on the start screen.',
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

type OpenTemplateProps = {
  template: BundledTemplate;
  /** Whether it matches the filter; null without a filter. */
  matches: boolean | null;
  onClose: () => void;
  onUse: () => void;
};

/** What a template is for, and the button that starts a protocol from it. */
const OpenTemplate = ({
  template,
  matches,
  onClose,
  onUse,
}: OpenTemplateProps) => {
  const intl = useAppIntl();
  const reduceMotion = usePrefersReducedMotion();
  const isPresent = useIsPresent();
  const headingId = useId();
  const descriptionId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const details = templateDetails[template.id];
  const question =
    details &&
    exampleQuestion(template.protocol, details.question, intl.locale);

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- moves the focus of the document to the heading when the card opens, also when it is opened again while it is still closing
  useEffect(() => {
    if (isPresent) heading.current?.focus();
  }, [isPresent]);

  const text: Variants = {
    hidden: {},
    visible: {
      opacity: 1,
      transition: reduceMotion
        ? {}
        : {
            delayChildren: TEXT_LEAVES.duration,
            staggerChildren: stagger.tight,
          },
    },
    exit: { opacity: 0, transition: reduced(TEXT_LEAVES, reduceMotion) },
  };
  const line: Variants = {
    hidden: { opacity: 0, y: 14 },
    visible: {
      opacity: 1,
      y: 0,
      transition: reduced(springs.settle, reduceMotion),
    },
  };
  const control: Variants = {
    hidden: { opacity: 0, scale: 0.6 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: reduced(springs.pop, reduceMotion),
    },
  };

  return (
    <motion.section
      data-card-text
      data-open-text
      aria-labelledby={headingId}
      // A card that is closing still shows its text, but only to the eye.
      inert={!isPresent}
      aria-hidden={!isPresent || undefined}
      variants={text}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="paper-card-text paper-open-text tablet-portrait:p-6 laptop:p-5 flex min-w-0 flex-col gap-3.5 p-5 pb-42"
    >
      <div className="flex shrink-0 items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2 pt-1">
          <motion.div variants={line}>
            <Heading
              ref={heading}
              id={headingId}
              tabIndex={-1}
              level="h3"
              variant="subheading"
              margin="none"
              lang="en"
              dir="auto"
              className="text-match-parent leading-none text-balance outline-none"
            >
              <TemplateName name={template.name} />
            </Heading>
            <FilterMatch matches={matches} />
          </motion.div>
          <motion.div variants={line}>
            <Paragraph margin="none" className="leading-snug text-balance">
              {details
                ? intl.formatMessage(details.summary)
                : template.description}
            </Paragraph>
          </motion.div>
        </div>
        <motion.div variants={control} className="shrink-0">
          <CloseButton
            variant="default-inverted"
            size="lg"
            title={intl.formatMessage(messages.closePreview)}
            onClick={onClose}
          />
        </motion.div>
      </div>
      {/* The description and the question scroll together, where the card is
            too low for them, so that the buttons always stay in view. */}
      <div className="-mt-1.5 flex min-h-16 flex-initial flex-col">
        <ScrollArea
          aria-labelledby={headingId}
          aria-describedby={descriptionId}
          nameWhenScrollableOnly
          fade={false}
          viewportClassName="paper-fades"
          // Here the arrow keys scroll, instead of opening the next card.
          onKeyDown={(event) => {
            if (event.key.startsWith('Arrow')) event.stopPropagation();
          }}
        >
          {details && (
            <motion.div
              ref={publishOpenTextEnd}
              variants={line}
              className="tablet-portrait:max-laptop:max-w-[56%]"
            >
              <Paragraph
                id={descriptionId}
                intent="smallText"
                margin="none"
                className="leading-normal"
              >
                {intl.formatMessage(details.description)}
              </Paragraph>
            </motion.div>
          )}
          {question && (
            <motion.div
              ref={publishQuestionEnd}
              variants={line}
              className="tablet-portrait:max-w-[56%] mt-3.5 flex flex-col gap-0.5"
            >
              <Paragraph
                intent="smallText"
                margin="none"
                className="leading-normal"
              >
                {intl.formatMessage(messages.exampleQuestion)}
              </Paragraph>
              <Heading
                level="label"
                margin="none"
                render={<p />}
                lang={question.lang}
                dir={question.dir}
                className="text-match-parent"
              >
                {question.text}
              </Heading>
            </motion.div>
          )}
        </ScrollArea>
      </div>
      <motion.div variants={line} className="mt-auto max-w-full shrink-0">
        <Button color="primary" wrap onClick={onUse}>
          {intl.formatMessage(messages.startFromTemplate)}
        </Button>
      </motion.div>
    </motion.section>
  );
};

export default OpenTemplate;
