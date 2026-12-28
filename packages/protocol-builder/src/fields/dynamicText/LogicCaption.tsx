import { useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextConditionalSectionCaseLabelProps } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';

import {
  conditionVersionMetaOf,
  conditionalSectionMetaOf,
} from '../../localization/messageDocument.ts';
import ConditionPreview from '../../rules/ConditionPreview.tsx';
import { RulePill } from '../../rules/RulePreview.tsx';
import { ValueToken } from '../../rules/ValueToken.tsx';
import { CaseLabel } from './CaseLabel.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import {
  type CaptionOfCase,
  captionOfCase,
  type CaseCaptionSources,
} from './versionLabels.ts';

/** The answer that a case is for, in the language that the protocol words it in. */
function Answer({ answer }: Readonly<{ answer: PresentationalText }>) {
  return (
    <ValueToken
      value={presentationalTextValue(answer)}
      {...useInterfaceLanguage(answer)}
    />
  );
}

/**
 * When a case of logic applies (`captionOfCase`), drawn where its settings are
 * not shown with it: its rules as rules are drawn everywhere, and an answer as
 * the attribute's pill and the answer's token. `logicCaseCaption` says the same
 * as a string.
 */
export function CaseCaption({
  caption,
  naming,
  conditionReading,
  className,
}: Pick<CaseCaptionSources, 'naming' | 'conditionReading'> &
  Readonly<{ caption: CaptionOfCase; className?: string }>) {
  const intl = useAppIntl();
  const language = useInterfaceLanguage();
  if (caption.kind === 'label') {
    return <CaseLabel label={caption.label} className={className} />;
  }
  return (
    <span {...language} className={className}>
      {caption.kind === 'rules'
        ? intl.formatMessage(caption.message, {
            rules: (
              <ConditionPreview
                key="rules"
                condition={conditionReading(caption.conditionId)}
              />
            ),
          })
        : intl.formatMessage(caption.message, {
            attribute: (
              <RulePill
                key="attribute"
                part="attribute"
                {...naming.pillFor(caption.value)}
              />
            ),
            answer: <Answer key="answer" answer={caption.answer} />,
          })}
    </span>
  );
}

/**
 * The caption over the content of one case of a conditional section: when the
 * case applies, in full (“If Age is at least 18”, `captionOfCase`).
 */
export function LogicCaption({
  blockMeta,
  sectionCase,
  index,
}: RichTextConditionalSectionCaseLabelProps) {
  const intl = useAppIntl();
  const { naming, locale, conditionReading, conditions } =
    useDynamicTextEnvironment();
  const caption = captionOfCase(
    {
      intl,
      naming,
      locale,
      conditionReading,
      conditions: conditions.values,
    },
    conditionalSectionMetaOf(blockMeta) ?? { kind: 'conditions' },
    sectionCase.key,
    conditionVersionMetaOf(sectionCase.meta),
    index,
  );
  return (
    <CaseCaption
      caption={caption}
      naming={naming}
      conditionReading={conditionReading}
      className="text-info inline-block max-w-full rounded-sm bg-[color-mix(in_oklab,var(--info)_10%,var(--input))] px-3.5 py-1 text-sm font-bold wrap-break-word [[data-theme=dark]_&:not([data-theme=light]_*)]:text-[color-mix(in_oklab,var(--info)_55%,var(--text))]"
    />
  );
}
