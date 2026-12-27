import { cloneElement, type ReactElement, useContext } from 'react';

import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';
import {
  type LocaleTag,
  messageShowsValues,
} from '@codaco/protocol-validation';

import { StageEditorFormContext } from '../form/stageEditorContext.ts';
import {
  useEditingLanguage,
  useLocalizedText,
} from '../localization/ProtocolLocalization.tsx';
import { useStageDynamicValues } from '../localization/useDynamicValueSite.ts';
import { DynamicMessageSummary } from './dynamicText/DynamicMessageSummary.tsx';

function StageMessage({
  message,
  markdown,
  locale,
}: Readonly<{ message: string; markdown: boolean; locale: LocaleTag }>) {
  const site = useStageDynamicValues();
  return (
    // A preview is drawn on the surface of a row's card, which is often
    // coloured: each pill of conditional text follows the colour of the text on
    // it, as the attribute pills do, rather than the conditional section's colour,
    // which is not legible on every card.
    <span className="contents [--conditional-text-tone:currentColor]">
      <DynamicMessageSummary
        message={message}
        markdown={markdown}
        // A row's preview is of a prompt or a label: text on one line, drawn
        // as a label, as the preview draws it without values.
        multiline={false}
        locale={locale}
        site={site}
      />
    </span>
  );
}

/**
 * How text a participant reads shows in a row's collapsed preview: in the
 * editing language, or in the one a participant reading that language would
 * be shown instead, with each value the interview fills in as the pill the
 * editor shows, and each piece of conditional text as the pill of its versions,
 * as the editor shows it.
 * Markdown is rendered as the participant will read it.
 */
export function DynamicTextPreview({
  value,
  markdown = true,
  render = <div />,
}: Readonly<{
  /** The stored text, in every language. */
  value: unknown;
  markdown?: boolean;
  /** The element the text is shown in. */
  render?: ReactElement<{ lang?: string; dir?: string }>;
}>) {
  const localize = useLocalizedText();
  const { editingLocale } = useEditingLanguage();
  const inStage = useContext(StageEditorFormContext) !== null;
  const shown = localize(value);
  const attributes = { lang: shown.lang, dir: shown.dir };

  if (inStage && messageShowsValues(shown.text)) {
    return cloneElement(
      render,
      attributes,
      <StageMessage
        message={shown.text}
        markdown={markdown}
        locale={shown.lang ?? editingLocale}
      />,
    );
  }
  if (markdown) {
    return (
      <RenderMarkdown render={cloneElement(render, attributes)}>
        {shown.text}
      </RenderMarkdown>
    );
  }
  return cloneElement(render, attributes, shown.text);
}
