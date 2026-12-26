import { BookOpenText } from 'lucide-react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { headingVariants } from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import StageNameField from '@codaco/protocol-builder/fields/StageNameField';
import { useStageIllustrationSettings } from '@codaco/protocol-builder/form/useStageIllustrationSettings';
import { useStageTypeInfo } from '@codaco/protocol-builder/interfaces/useStageTypeInfo';
import { useStageName } from '@codaco/protocol-builder/naming/useStageName';
import StagePicture from '~/components/StagePicture';
import { usePublishedBlockHeight } from '~/hooks/usePublishedBlockHeight';
import { STAGE_HERO_HEIGHT_VARIABLE } from '~/utils/stageHeroHeight';

import WalkthroughButton from './walkthrough/WalkthroughButton';

const messages = defineMessages({
  position: {
    id: 'architect.stageEditor.stageTitle.position',
    defaultMessage: 'Stage {index, number} of {total, number}',
    description:
      'Where the stage being edited sits in the interview, shown above its name. index is one-based. A stage is one step of an interview.',
  },
  stageType: {
    id: 'architect.stageEditor.stageTitle.stageType',
    defaultMessage: 'Stage type',
    description:
      'Small label below the name of the stage being edited, above the name of its type, such as “Ego Form” or “Sociogram”. A stage is one step of an interview. The Walkthrough and Documentation buttons, which are about this type of stage, follow it.',
  },
  documentation: {
    id: 'architect.stageEditor.stageTitle.documentation',
    defaultMessage: 'Documentation',
    description:
      'Link beside the name of the stage being edited, to the documentation for this type of interview interface.',
  },
});

/**
 * The stage being edited, at the top of its page: what kind of stage it is,
 * where it sits in the interview, and what the researcher calls it.
 *
 * Architect's rather than the package's, for the same reason the section list
 * is: the package publishes the name as a field and the facts about the
 * interface, and what a title LOOKS like belongs to the app. Architect also
 * opts into the proposed name, which is this app's decision about authoring
 * rather than the protocol's.
 *
 * Rendered from the editor's HEADER slot: inside the stage form's provider,
 * because the name is a field of it, and above the form's own fields.
 */
export default function StageTitle({
  position,
}: Readonly<{
  /**
   * Where this stage sits in the interview. Handed in rather than read here:
   * it is the only thing this draws that comes from Redux rather than from the
   * open edit, and a title that reached for the store could not be drawn
   * anywhere else.
   */
  position?: Readonly<{ index: number; total: number }>;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const { stageType, interfaceName, documentationUrl } = useStageTypeInfo();
  const illustrationSettings = useStageIllustrationSettings();
  const { label } = useStageName();
  // Published for the route, which starts the section list in the column
  // beside this one below this block rather than level with it.
  const hero = usePublishedBlockHeight<HTMLDivElement>(
    STAGE_HERO_HEIGHT_VARIABLE,
  );

  return (
    <div
      ref={hero}
      aria-labelledby={headingId}
      // 1.75rem above the title and 3.5rem below it, of which only 2rem is
      // stated: the shell lays its slots out with `gap-6`, so the other 1.5rem
      // is already there.
      //
      // That 2rem is PADDING rather than the margin it reads as, so that the
      // height published above counts it: the route offsets the section list
      // by this block plus what separates it from the editor's first card, and
      // a margin would leave the route restating a second measurement of its
      // own. Same space either way — margins do not collapse in a flex
      // container, and this block paints no background or border.
      //
      // Two columns from `48rem` of the editor's own column, which is what
      // answers the query from the header slot. The editor pads that column by
      // 24px a side, so at the threshold the name has 768 − 48 − 14rem − 32 =
      // 464px; below it the rail would take room the name has not got.
      className="flex w-full flex-col gap-5 pt-7 pb-8 @min-[48rem]:grid @min-[48rem]:grid-cols-[14rem_auto] @min-[48rem]:gap-8 @min-[48rem]:pt-10"
    >
      <div className="flex items-center justify-center">
        {/*
          Decorative timeline rail behind the illustration: `h-56` is the
          `h-28` picture plus 3.5rem of bleed each end, `-top-13` centres it on
          the picture, and `border-s-10` matches the badge timeline accent.
        */}
        <div className="before:border-neon-coral relative before:absolute before:inset-s-[50%] before:-top-13 before:h-56 before:border-s-10 before:mask-[linear-gradient(180deg,transparent,rgb(0,0,0)_20%,rgb(0,0,0)_80%,transparent_100%)]">
          {/* Decorative: the panel below names the interface. */}
          <StagePicture
            type={stageType}
            settings={illustrationSettings}
            className="border-navy-taupe relative h-28 w-auto rounded-sm border-2"
          />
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
        {position && (
          <Paragraph
            emphasis="muted"
            className={headingVariants({
              level: 'label',
              variant: 'all-caps',
              margin: 'none',
            })}
          >
            {intl.formatMessage(messages.position, {
              index: position.index,
              total: position.total,
            })}
          </Paragraph>
        )}
        <StageNameField proposeName />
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
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <WalkthroughButton />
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
