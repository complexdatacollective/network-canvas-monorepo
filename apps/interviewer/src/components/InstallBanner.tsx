import { useState, useSyncExternalStore } from 'react';

import type { IntlShape } from '@codaco/app-i18n/messages';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  type BrowserStorageProfile,
  getBrowserStorageProfile,
  StorageRiskBanner,
} from '@codaco/fresco-ui/StorageRiskBanner';
import {
  getDeferredPrompt,
  promptInstall,
  subscribeInstallPrompt,
} from '~/lib/pwa/installPrompt';

const messages = defineMessages({
  installInterviewer: {
    id: 'interviewer.installBanner.installInterviewer',
    defaultMessage: 'Install Interviewer',
    description:
      'Accessible name of the banner on the home screen that urges installing the app to protect collected data, read only by screen readers.',
  },
  chromiumPrompt: {
    id: 'interviewer.installBanner.chromiumPrompt',
    defaultMessage:
      '{browserName} rarely removes Network Canvas data automatically, but interview data stored in a browser tab is not guaranteed. Install Interviewer now, before collecting data, to protect your interview data from being deleted.',
    description:
      'Install banner text on the home screen for Chromium browsers when an install button is offered. browserName is the browser name. Warns that data in a browser tab is not guaranteed and urges installing before collecting data.',
  },
  chromiumManual: {
    id: 'interviewer.installBanner.chromiumManual',
    defaultMessage:
      "{browserName} rarely removes Network Canvas data automatically, but interview data stored in a browser tab is not guaranteed. Before collecting data, use the install icon in the browser's address bar to install Interviewer and protect your interview data from being deleted.",
    description:
      'Install banner text on the home screen for Chromium browsers with no install button; directs the researcher to the install icon in the address bar. browserName is the browser name.',
  },
  storagePressure: {
    id: 'interviewer.installBanner.storagePressure',
    defaultMessage:
      '{browserName} may remove Network Canvas data when this device runs low on storage. Before collecting data, allow persistent storage when {browserName} asks and install Interviewer if your device supports it to protect your interview data from being deleted.',
    description:
      'Install banner text on the home screen for browsers that may remove data when the device is low on storage. browserName is the browser name. Urges allowing persistent storage and installing.',
  },
  webKit: {
    id: 'interviewer.installBanner.webKit',
    defaultMessage:
      '{usesWebKit, select, true {{browserName} uses WebKit, which is known to remove Network Canvas data after 7 days of inactivity.} other {{browserName} is known to remove Network Canvas data after 7 days of inactivity.}} Install Interviewer now, before collecting data, to protect your interview data from being deleted: {target, select, dock {choose Share → Add to Dock.} other {choose Share → Add to Home Screen.}}',
    description:
      'Install banner text on the home screen for browsers that delete site data after 7 days of inactivity. browserName is the browser name; usesWebKit selects wording about the WebKit engine; target selects Add to Dock (Mac) or Add to Home Screen. Share and the menu items are browser UI names.',
  },
});

const SESSION_DISMISS_KEY = 'interviewer:install-banner-dismissed';

// Installed detection: the display-mode media query covers Chromium and
// Safari dock apps; the legacy navigator.standalone flag covers iOS/iPadOS
// home-screen apps.
const isInstalledDisplayMode = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  ) {
    return true;
  }
  return navigator.standalone === true;
};

const readSessionDismissed = () => {
  try {
    return sessionStorage.getItem(SESSION_DISMISS_KEY) === 'true';
  } catch {
    return false;
  }
};

// Risk selects both intent and copy. The Interviewer wording deliberately
// foregrounds unexported research data, whose loss is irreversible.
function bannerMessage(
  profile: BrowserStorageProfile,
  canPromptInstall: boolean,
  intl: IntlShape,
): string {
  const { browserName, engine, risk } = profile;
  if (risk === 3)
    return intl.formatMessage(
      canPromptInstall ? messages.chromiumPrompt : messages.chromiumManual,
      { browserName },
    );
  if (risk === 2)
    return intl.formatMessage(messages.storagePressure, { browserName });
  const isMac =
    navigator.platform.startsWith('Mac') && navigator.maxTouchPoints === 0;
  return intl.formatMessage(messages.webKit, {
    browserName,
    usesWebKit: String(engine === 'webkit' && browserName !== 'Safari'),
    target: isMac ? 'dock' : 'home',
  });
}

// Pure presentation: a quiet full-width strip urging install, with an
// optional one-tap Install action when the browser offered a deferred
// prompt. It exists for data safety, not convenience — browsers can evict a
// website's stored data, while installation protects against routine cleanup.
export function InstallBannerView({
  profile,
  canPromptInstall,
  onInstall,
  onDismiss,
}: {
  profile: BrowserStorageProfile;
  canPromptInstall: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  const intl = useAppIntl();
  return (
    <StorageRiskBanner
      aria-label={intl.formatMessage(messages.installInterviewer)}
      risk={profile.risk}
      installAction={canPromptInstall ? onInstall : undefined}
      onDismissed={onDismiss}
    >
      {bannerMessage(profile, canPromptInstall, intl)}
    </StorageRiskBanner>
  );
}

// A quiet full-width strip at the top of the dashboard whenever the app is
// running in a browser tab rather than as an installed app. It exists for
// data safety, not convenience: browsers can evict a website's stored data,
// while installation protects against routine cleanup — so researchers should
// install before collecting interviews. Dismissal lasts one session; the risk
// persists, so it returns next launch.
export function InstallBanner() {
  const deferredPrompt = useSyncExternalStore(
    subscribeInstallPrompt,
    getDeferredPrompt,
  );
  const [dismissed, setDismissed] = useState(readSessionDismissed);
  // Static per page load: installing mid-session still requires launching the
  // installed app, so the strip staying up in the old tab is accurate.
  const [installed] = useState(isInstalledDisplayMode);

  if (installed || dismissed) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, 'true');
    } catch {
      // Private mode etc.: the in-memory state still hides it for this session.
    }
    setDismissed(true);
  };

  const canPromptInstall = deferredPrompt !== null;
  const profile = getBrowserStorageProfile();

  return (
    <InstallBannerView
      profile={profile}
      canPromptInstall={canPromptInstall}
      onInstall={() => void promptInstall()}
      onDismiss={dismiss}
    />
  );
}
