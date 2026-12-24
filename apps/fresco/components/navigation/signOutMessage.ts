import { defineMessages } from '@codaco/app-i18n/messages';

export const { signOut: signOutMessage } = defineMessages({
  signOut: {
    id: 'fresco.UserMenu.signOut',
    defaultMessage: 'Sign out',
    description:
      'Button in the dashboard header that signs the researcher out of Fresco. A verb, not a status.',
  },
});
