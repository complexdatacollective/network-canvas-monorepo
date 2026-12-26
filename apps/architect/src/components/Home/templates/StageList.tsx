import { createElement } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  stageTypeColorStyle,
  stageTypeIcon,
} from '@codaco/fresco-ui/stages/stageTypes';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { resolveTranslation } from '@codaco/protocol-builder/localization/localizedText';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/** The stages of a protocol, each with the icon and colour of its interface. */
const StageList = ({ protocol }: { protocol: CurrentProtocol }) => {
  const intl = useAppIntl();
  return (
    <ol
      aria-label="Stages"
      lang="en"
      className="flex flex-col gap-2 border-t border-current/15 pt-3"
    >
      {protocol.stages.map(({ id, type, label }) => {
        const { color, contrast } = stageTypeColorStyle(type);
        const { text, lang, dir } = resolveTranslation(
          label,
          protocol.localization,
          intl.locale,
        );
        return (
          <li key={id} lang={intl.locale} className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-6.5 shrink-0 place-items-center rounded-full"
              style={{ backgroundColor: color, color: contrast }}
            >
              {createElement(stageTypeIcon(type), { className: 'size-3.5' })}
            </span>
            <span className="sr-only">{interfaceDisplayName(type, intl)}</span>
            <Paragraph
              intent="smallText"
              margin="none"
              lang={lang}
              dir={dir}
              className="text-match-parent min-w-0"
            >
              {text}
            </Paragraph>
          </li>
        );
      })}
    </ol>
  );
};

export default StageList;
