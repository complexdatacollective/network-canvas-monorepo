'use client';

import { useId } from 'react';

import RichSelectGroupField from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';

import { LocalizedText } from '../../localization/LocalizedText';
import { useProtocolLocale } from '../../localization/ProtocolLocalizationProvider';
import { useStageWording } from '../../localization/useStageWording';
import type { StageProps } from '../../types';

type LanguageChooserProps = StageProps<'LanguageChooser'>;

/**
 * Lets the participant state which of the protocol's languages the interview
 * is shown in. A choice applies at once, to protocol content and the built-in
 * interface alike; leaving the preselected language unchanged states nothing.
 * Its heading is the stage's own text, so it too changes with the choice.
 */
const LanguageChooser = ({ stage }: LanguageChooserProps) => {
  const headingId = useId();
  const title = useStageWording(stage).text('title');
  const { locale, options, setLocale } = useProtocolLocale();

  return (
    <ScrollArea
      className="m-0 size-full"
      viewportClassName="scroll-py-(--interview-bottom-row)"
    >
      {/* oxlint-disable-next-line tailwindcss/no-conflicting-classes -- min-h-full deliberately overrides the interface utility's min-h-0, so the stage fills the scroll area */}
      <div className="interface mx-auto min-h-full max-w-[80ch] py-(--interview-bottom-row)">
        <Surface className="grow-0" noContainer spacing="lg" shadow="lg">
          <LocalizedText
            value={title}
            render={
              <Heading id={headingId} level="h1" className="mb-6 text-center" />
            }
          />
          <RichSelectGroupField
            aria-labelledby={headingId}
            options={options.map((option) => ({
              value: option.locale,
              label: {
                text: option.label,
                lang: option.locale,
                dir: option.direction,
              },
            }))}
            value={locale}
            onChange={(next) => {
              if (typeof next === 'string') setLocale(next);
            }}
          />
        </Surface>
      </div>
    </ScrollArea>
  );
};

export default LanguageChooser;
