import LocaleSwitcher from '@codaco/fresco-ui/navigation/LocaleSwitcher';
import { cx } from '~/utils/cva';

import { useArchitectLocale } from './ArchitectI18nProvider';
import { architectLocales } from './locales';

type ArchitectLocaleSwitcherProps = {
  /**
   * The trigger's look, from the row it sits among. Without it the trigger is
   * the switcher's own button, for a header that has no look for controls.
   */
  className?: string;
  /** `icon` shows the globe alone, for a header without room for the name. */
  display?: 'label' | 'icon';
};

/** The language control of Architect's headers. */
export default function ArchitectLocaleSwitcher({
  className,
  display = 'label',
}: ArchitectLocaleSwitcherProps) {
  const controller = useArchitectLocale();
  if (controller === null) return null;
  const { preference, automaticLocale, saveState, setLocale } = controller;
  return (
    <LocaleSwitcher
      options={architectLocales}
      value={preference}
      automaticLocale={automaticLocale}
      searchable
      onChange={setLocale}
      saveState={saveState}
      persistence="device"
      display={display}
      renderTrigger={
        className === undefined ? undefined : (
          // Named by the switcher, which sets the language on it at runtime.
          // oxlint-disable-next-line jsx-a11y/control-has-associated-label
          <button
            type="button"
            className={cx(
              'inline-flex cursor-pointer items-center border-0 bg-transparent p-0',
              className,
            )}
          />
        )
      }
    />
  );
}
