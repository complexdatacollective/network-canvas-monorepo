'use client';

import { useAppIntl } from '@codaco/app-i18n/react';
import { signOutMessage } from '~/components/navigation/signOutMessage';
import { useSignOut } from '~/components/navigation/useSignOut';
import SubmitButton from '~/components/SubmitButton';

const UserMenu = () => {
  const intl = useAppIntl();
  const signOut = useSignOut();

  return (
    <form action={() => void signOut()}>
      <SubmitButton color="secondary" type="submit">
        {intl.formatMessage(signOutMessage)}
      </SubmitButton>
    </form>
  );
};

export default UserMenu;
