import { BookOpenText } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import StageNameField from '../fields/StageNameField.tsx';
import { useStageIllustrationSettings } from '../form/useStageIllustrationSettings.ts';
import StagePicture from '../interfaces/StagePicture.tsx';
import { useStageTypeInfo } from '../interfaces/useStageTypeInfo.ts';
import { useStageName } from '../naming/useStageName.ts';

const messages = defineMessages({
  stageType: {
    id: 'protocolBuilder.stageTitle.stageType',
    defaultMessage: 'Stage type',
    description:
      'Small label below the name of the stage being edited, above the name of its type, such as “Ego Form” or “Sociogram”. A stage is one step of an interview. The Walkthrough and Documentation buttons, which are about this type of stage, follow it.',
  },
  documentation: {
    id: 'protocolBuilder.stageTitle.documentation',
    defaultMessage: 'Documentation',
    description:
      'Link beside the name of the stage being edited, to the documentation for this type of interview interface.',
  },
});

/**
 * The stage being edited, at the top of its page: what the researcher calls it
 * and what kind of stage it is.
 *
 * Rendered from the editor's HEADER slot: inside the stage form's provider,
 * because the name is a field of it, and above the form's own fields. A page
 * with a list of the sections beside the editor draws it above both, through a
 * portal.
 */
export default function StageTitle({
  walkthrough,
}: Readonly<{
  /** The button that opens the guide to this type of stage. */
  walkthrough?: ReactNode;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const { stageType, interfaceName, documentationUrl } = useStageTypeInfo();
  const illustrationSettings = useStageIllustrationSettings();
  const { label } = useStageName();

  return (
    <div
      aria-labelledby={headingId}
      // From `60rem` of the page's own column, the columns are those of the
      // section list and the editor (`StageEditorPage`): the picture is above
      // the list, and the name begins where the sections do. Where the page has
      // one column, the picture is beside the name from `48rem`, and above it
      // below that, where it would take room that the name has not got.
      className="flex w-full flex-col gap-5 pt-7 pb-8 @min-[48rem]:grid @min-[48rem]:grid-cols-[14rem_auto] @min-[48rem]:gap-8 @min-[48rem]:pt-10 @min-[60rem]:grid-cols-[16rem_minmax(0,1fr)] @min-[60rem]:gap-10"
    >
      <div className="flex items-center justify-center">
        {/*
          Decorative line behind the illustration: `h-56` is the
          `h-28` picture plus 3.5rem of bleed each end, `-top-13` centres it on
          the picture, and `border-s-10` matches the lines on the map of the stages.
          Above the name, the line ends sooner, so that it does not cross it.
        */}
        <div className="before:border-neon-coral relative before:absolute before:inset-s-[50%] before:-top-13 before:h-44 before:border-s-10 before:mask-[linear-gradient(180deg,transparent,rgb(0,0,0)_20%,rgb(0,0,0)_80%,transparent_100%)] @min-[48rem]:before:h-56">
          {/* Decorative: the panel below names the interface. */}
          <span data-part="stage-picture" className="relative block rounded-sm">
            <StagePicture
              type={stageType}
              settings={illustrationSettings}
              className="border-navy-taupe relative h-28 w-auto rounded-sm border-2"
            />
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-center">
        {/*
          A heading rather than a label: the visible one is the name field,
          which is a control and cannot be a heading. `h2` because the route's
          own `h1` is the stage's name, and everything the editor draws counts
          from here. Hidden, so the hero input is the only title on screen.
        */}
        <h2 id={headingId} className="sr-only">
          {label}
        </h2>
        <div data-part="stage-name">
          <StageNameField proposeName />
        </div>
        {/*
          What the stage's type is, and the two guides to that type, which is
          why they share a panel. The type is text: it cannot be pressed, and
          must not look as the buttons beside it do. A long name takes a
          second line before it moves the buttons, which go below it only
          where the picture is above the title too.
        */}
        <Surface
          noContainer
          spacing="none"
          shadow="sm"
          className="mt-3 flex w-fit max-w-full flex-wrap items-center gap-x-6 gap-y-3 py-2.5 ps-5 pe-3 @min-[48rem]:flex-nowrap"
        >
          <div className="min-w-0">
            <Paragraph intent="caption" emphasis="muted" margin="none">
              {intl.formatMessage(messages.stageType)}
            </Paragraph>
            <Paragraph
              margin="none"
              className="font-heading leading-tight font-bold text-balance"
            >
              {interfaceName}
            </Paragraph>
          </div>
          <div className="flex flex-wrap items-center gap-3 @min-[48rem]:shrink-0">
            {walkthrough}
            <Button
              asChild
              size="sm"
              color="secondary"
              icon={<BookOpenText aria-hidden />}
            >
              <a
                href={documentationUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {intl.formatMessage(messages.documentation)}
              </a>
            </Button>
          </div>
        </Surface>
      </div>
    </div>
  );
}
