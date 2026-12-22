import type { ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { getHasUnusedAssets, getUnusedAssets } from '~/selectors/issues';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderStrong = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const messages = defineMessages({
  unused: {
    id: 'architect.assetBrowser.unusedAssetsAlert.unused',
    defaultMessage:
      '{count, plural, one {# unused resource} other {# unused resources}}',
    description:
      'Title of the warning at the top of the resource library, and in the Issues panel of the toolbar, when some resources are not used by any stage. count is the number of unused resources (uploaded files or API keys).',
  },
  notUsedByAnyStage: {
    id: 'architect.assetBrowser.unusedAssetsAlert.notUsedByAnyStage',
    defaultMessage:
      '{count, plural, one {This resource is not used by any stage in your protocol and is marked <strong>Unused</strong> below. Reference it in a stage, or remove it to keep your protocol tidy.} other {These resources are not used by any stage in your protocol and are marked <strong>Unused</strong> below. Reference them in a stage, or remove them to keep your protocol tidy.}}',
    description:
      'Body of the warning at the top of the resource library about resources that no stage uses. count is the number of unused resources; strong marks the word Unused, which matches the Unused badge shown on each such resource card.',
  },
  issueDescription: {
    id: 'architect.assetBrowser.unusedAssetsAlert.issueDescription',
    defaultMessage:
      '{count, plural, one {This resource is not used by any stage in your protocol. Use it in a stage, or remove it from the Resource Library.} other {These resources are not used by any stage in your protocol. Use them in a stage, or remove them from the Resource Library.}}',
    description:
      'Text of the warning in the Issues panel of the toolbar about resources that no stage uses. count is the number of unused resources. A list of their names follows, and then a link to the Resource Library.',
  },
  openResourceLibrary: {
    id: 'architect.assetBrowser.unusedAssetsAlert.openResourceLibrary',
    defaultMessage: 'Go to the Resource Library',
    description:
      'Link in the warning about unused resources in the Issues panel of the toolbar. It opens the Resource Library page, where the resources can be removed.',
  },
});

/**
 * Page-level warning shown in the Resource Library when the protocol contains
 * resources that aren't referenced by any stage. Renders nothing when every
 * resource is in use.
 */
const UnusedAssetsAlert = () => {
  const intl = useAppIntl();
  const { count } = useSelector(getUnusedAssets);

  if (count === 0) {
    return null;
  }

  return (
    <Alert variant="warning">
      <AlertTitle>
        {intl.formatMessage(messages.unused, {
          count: count,
        })}
      </AlertTitle>
      <AlertDescription>
        {intl.formatMessage(messages.notUsedByAnyStage, {
          count,

          strong: renderStrong,
        })}
      </AlertDescription>
    </Alert>
  );
};

export const useUnusedAssetsIssueShown = () => useSelector(getHasUnusedAssets);

/**
 * The same warning in the Issues panel, which can be read from any page: it
 * names the resources and links to the Resource Library, where they can be
 * removed. Renders nothing when every resource is in use.
 */
export const UnusedAssetsIssue = () => {
  const intl = useAppIntl();
  const { count, names } = useSelector(getUnusedAssets);

  if (count === 0) {
    return null;
  }

  return (
    <Alert variant="warning">
      <AlertTitle>{intl.formatMessage(messages.unused, { count })}</AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          {intl.formatMessage(messages.issueDescription, { count })}
        </span>
        <ul className="list-disc ps-5">
          {names.map((name, index) => (
            // Two resources can have one name, and the list has no other key.
            <li
              key={`${index}:${name}`}
              dir="auto"
              className="text-match-parent wrap-anywhere"
            >
              {name}
            </li>
          ))}
        </ul>
        <NativeLink render={<Link href="/protocol/assets" />}>
          {intl.formatMessage(messages.openResourceLibrary)}
        </NativeLink>
      </AlertDescription>
    </Alert>
  );
};

export default UnusedAssetsAlert;
