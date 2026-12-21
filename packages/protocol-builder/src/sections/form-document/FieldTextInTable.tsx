import { useAppIntl } from '@codaco/app-i18n/react';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import { headingVariants } from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { LocaleTag, LocalizedString } from '@codaco/protocol-validation';

import { DynamicMessageSummary } from '../../fields/dynamicText/DynamicMessageSummary.tsx';
import type { DynamicMessageSite } from '../../fields/dynamicText/messageSite.ts';
import {
  type ProtocolLocalization,
  resolveTranslation,
} from '../../localization/localizedText.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';

// The question looks as the interview's field label does (and as the block's
// own question does in the stage editor).
const FIELD_LABEL_CLASSES = headingVariants({ level: 'label', margin: 'none' });

type FieldTextInTableProps = Readonly<{
  /** The field's question in each language. */
  question: LocalizedString | undefined;
  /** The field's hint in each language. */
  hint: LocalizedString | undefined;
  /** The language of the cell. */
  locale: LocaleTag;
  localization: ProtocolLocalization | undefined;
  site: Pick<DynamicMessageSite, 'context' | 'conditions'>;
}>;

/**
 * A field's question and hint in a cell of the translation table, as the
 * participant reading `locale` reads them: in that language, or muted in the
 * language that the interview falls back to. They are translated in rows of
 * their own, so they are only read here, and the field's control is not
 * drawn. A field with no question in any language says so. The same drawing
 * serves a cell that shows the form's text and a cell that edits it, so a
 * cell keeps its layout when it is edited.
 */
export function FieldTextInTable({
  question,
  hint,
  locale,
  localization,
  site,
}: FieldTextInTableProps) {
  const intl = useAppIntl();
  const interfaceLanguage = useInterfaceLanguage();
  const shown = (value: LocalizedString | undefined) => {
    const resolved = resolveTranslation(value, localization, locale);
    if (resolved.text === '' || resolved.lang === undefined) return null;
    return (
      <span
        lang={resolved.lang}
        dir={resolved.dir}
        className={cx(resolved.lang !== locale && 'text-current/60')}
      >
        <DynamicMessageSummary
          message={resolved.text}
          markdown
          multiline={false}
          locale={resolved.lang}
          site={site}
        />
      </span>
    );
  };
  const questionShown = shown(question);
  const hintShown = shown(hint);
  return (
    <div className="flex flex-col select-none" data-field-text-in-table="">
      <div className={FIELD_LABEL_CLASSES} data-field-question="">
        {questionShown ?? (
          <span {...interfaceLanguage} className="text-current/60 italic">
            {intl.formatMessage(messages.tableLabelPlaceholder)}
          </span>
        )}
      </div>
      {hintShown !== null && (
        <div className="text-sm text-current/70" data-field-hint-text="">
          {hintShown}
        </div>
      )}
    </div>
  );
}
