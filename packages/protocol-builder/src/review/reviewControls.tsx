import type { MouseEvent } from 'react';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { AppErrorMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Button, type ButtonProps } from '@codaco/fresco-ui/Button';

import { useEditorAccess } from '../host/EditorHostProvider.tsx';
import { describeReadOnly } from '../languages/describeEditFailure.ts';

/**
 * A button that stays focusable while it is unavailable, so a keyboard or
 * screen reader user still finds it and hears why (`aria-describedby` naming
 * the visible reason), as they would see it. `unavailable` marks it
 * `aria-disabled`, which Button's `ui-disabled` styles answer, and refuses
 * the activation.
 */
export const GuardedButton = ({
  unavailable = false,
  onClick,
  ...props
}: ButtonProps & { unavailable?: boolean }) => (
  <Button
    {...props}
    aria-disabled={unavailable || undefined}
    onClick={(event: MouseEvent<HTMLButtonElement>) => {
      if (unavailable) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    }}
  />
);

/**
 * Why a choice was not kept while the researcher may only read the protocol.
 * `ownOtherTab` says so for a protocol that they are editing in another tab,
 * where they can make the choice instead.
 */
export const ReadOnlyRefusal = ({
  ownOtherTab,
}: {
  ownOtherTab: MessageDescriptor;
}) => {
  const intl = useAppIntl();
  const access = useEditorAccess();
  return access.state === 'readOnly' && access.reason.kind !== 'ownOtherTab' ? (
    <AppErrorMessage error={describeReadOnly(access.reason)} />
  ) : (
    intl.formatMessage(ownOtherTab)
  );
};
