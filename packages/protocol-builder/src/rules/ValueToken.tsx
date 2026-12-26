import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';

/**
 * A value that an attribute or a function is compared with, among the words of
 * a rule: square and grey, so that it reads as neither a word of the sentence,
 * nor an attribute (a round pill in the colour of its type), nor a button. It has
 * its own colours, so it is legible in a caption of any colour. Its border is
 * what shows it in print, where backgrounds are left out.
 *
 * It is a `bdi`, so a value in the protocol's language keeps its own direction
 * among the words of the interface.
 */
export function ValueToken({
  value,
  dir,
  lang,
  markdown = false,
}: Readonly<{
  value: string;
  dir?: 'ltr' | 'rtl' | 'auto' | undefined;
  lang?: string | undefined;
  /** Whether the value is an option's label, which is Markdown. */
  markdown?: boolean;
}>) {
  const token = (
    <bdi
      dir={dir}
      lang={lang}
      data-rule-part="value"
      className="text-input-contrast inline-block max-w-full rounded-[0.25rem] border border-current/40 bg-[color-mix(in_oklab,var(--input-contrast)_8%,var(--input))] px-1.5 py-0.5 align-baseline leading-tight font-medium wrap-anywhere whitespace-normal"
    >
      {markdown ? undefined : value}
    </bdi>
  );
  return markdown ? (
    <RenderMarkdown render={token}>{value}</RenderMarkdown>
  ) : (
    token
  );
}
