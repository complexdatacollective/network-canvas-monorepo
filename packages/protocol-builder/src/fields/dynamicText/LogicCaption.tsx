import { useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextLogicBranchLabelProps } from '@codaco/fresco-ui/form/fields/RichTextEditor';

import {
  conditionVersionMetaOf,
  conditionalSectionMetaOf,
} from '../../localization/messageDocument.ts';
import { VersionLabel } from './CaseRules.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { logicCaseCaption } from './versionLabels.ts';

/**
 * The caption over the content of one case of a conditional section: when the
 * case applies, in full (“If Age is at least 18”, `logicCaseCaption`).
 */
export function LogicCaption({
  blockMeta,
  branch,
  index,
}: Pick<RichTextLogicBranchLabelProps, 'blockMeta' | 'branch' | 'index'>) {
  const intl = useAppIntl();
  const { naming, locale, conditionSentence, conditions } =
    useDynamicTextEnvironment();
  const label = logicCaseCaption(
    {
      intl,
      naming,
      locale,
      conditionSentence,
      hasCondition: (conditionId) =>
        Object.hasOwn(conditions.values, conditionId),
    },
    conditionalSectionMetaOf(blockMeta) ?? { kind: 'conditions' },
    branch.key,
    conditionVersionMetaOf(branch.meta),
    index,
  );
  return (
    <VersionLabel
      label={label}
      className="text-info inline-block max-w-full rounded-sm bg-[color-mix(in_oklab,var(--info)_10%,var(--input))] px-3.5 py-1 text-sm font-bold wrap-break-word"
    />
  );
}
