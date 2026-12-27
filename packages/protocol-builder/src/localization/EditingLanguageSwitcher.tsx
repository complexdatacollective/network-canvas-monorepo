import { ChevronDown, Languages } from 'lucide-react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { sortByLanguageName } from '@codaco/protocol-validation';

import { languageMessages } from './languageNames.ts';
import {
  LanguageName,
  LanguageOptionLabel,
  useLanguageNaming,
} from './LanguageNaming.tsx';
import { missingLocalesAcross } from './localizedText.ts';
import { useEditingLanguage } from './ProtocolLocalization.tsx';

export type EditingLanguageSwitcherProps = Readonly<{
  /**
   * The localized strings being edited or previewed, so each language can say
   * whether it is translated. A language is missing when any of them has no
   * translation in it; with none to check, nothing is.
   */
  values: readonly unknown[];
  disabled?: boolean;
  className?: string;
}>;

/**
 * Chooses which of the protocol's languages the editor is writing in.
 *
 * Every localized field draws one beside its control and they all move
 * together, so the menu doubles as the field's record of which languages its
 * text still has to be translated into. The button says so itself, on one
 * line. Where there is no room for the badges, only the number of missing
 * translations is left beside the language's name. A protocol written in one language has
 * nothing to choose between, and draws nothing.
 */
export function EditingLanguageSwitcher({
  values,
  disabled = false,
  className,
}: EditingLanguageSwitcherProps) {
  const intl = useAppIntl();
  const { name } = useLanguageNaming();
  const { localization, locale, setLocale } = useEditingLanguage();

  if (
    localization === undefined ||
    locale === undefined ||
    localization.locales.length < 2
  ) {
    return null;
  }

  const missing = missingLocalesAcross(values, localization);
  const languages = sortByLanguageName(localization.locales, name, intl.locale);

  return (
    <div className={cx('@container flex min-w-0', className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={
            <Button
              size="sm"
              variant="text"
              // Text follows the surface the field sits on, so the trigger
              // stays legible on dark and coloured surfaces. Hover tints that
              // same colour rather than inverting to `--published-bg`, which
              // a surface may not set.
              className="ui-enabled:not-aria-expanded:hover:bg-current/10 ui-enabled:not-aria-expanded:hover:text-current"
              icon={<Languages aria-hidden="true" className="shrink-0" />}
            />
          }
        >
          <span className="sr-only" lang="en">
            Editing language
          </span>
          <span className="truncate">
            <LanguageName locale={locale} />
          </span>
          {locale === localization.defaultLocale && (
            <Badge
              size="sm"
              tone="neutral"
              appearance="outline"
              // No tint: with one, its text is too faint on an accent surface.
              className="hidden shrink-0 bg-transparent text-current @min-[22rem]:inline-flex"
            >
              {intl.formatMessage(languageMessages.defaultLanguage)}
            </Badge>
          )}
          {missing.size > 0 && (
            <Badge
              size="sm"
              tone="warning"
              appearance="outline"
              className="shrink-0 text-current"
            >
              <span aria-hidden="true" className="@min-[22rem]:hidden">
                {intl.formatNumber(missing.size)}
              </span>
              <span className="sr-only @min-[22rem]:not-sr-only">
                {intl.formatMessage(languageMessages.missingCount, {
                  count: missing.size,
                })}
              </span>
            </Badge>
          )}
          <ChevronDown aria-hidden="true" className="shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            aria-label="Editing language"
            value={locale}
            onValueChange={(next) => {
              if (typeof next === 'string') setLocale(next);
            }}
          >
            {languages.map((declared) => (
              <DropdownMenuRadioItem
                key={declared}
                value={declared}
                closeOnClick
                className="gap-3"
              >
                <LanguageOptionLabel locale={declared} />
                {declared === localization.defaultLocale && (
                  <Badge size="sm" tone="neutral" appearance="outline">
                    {intl.formatMessage(languageMessages.defaultLanguage)}
                  </Badge>
                )}
                {missing.has(declared) && (
                  <Badge size="sm" tone="warning" appearance="outline">
                    {intl.formatMessage(languageMessages.missingTranslation)}
                  </Badge>
                )}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
