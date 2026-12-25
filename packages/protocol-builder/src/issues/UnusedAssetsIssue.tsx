import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import { unusedAssetsOf } from '@codaco/protocol-builder-core/derived/issues';

import { resourceUseMessages } from '../display/assetMetadataMessages.ts';
import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';
import type { IssueNoteProps } from './PlaceLink.tsx';

const messages = defineMessages({
  issueDescription: {
    id: 'protocolBuilder.unusedAssetsIssue.issueDescription',
    defaultMessage:
      '{count, plural, one {This resource is not used by any stage in your protocol. Use it in a stage, or remove it from the Resource Library.} other {These resources are not used by any stage in your protocol. Use them in a stage, or remove them from the Resource Library.}}',
    description:
      'Text of the warning in the Issues panel of the toolbar about resources that no stage uses. count is the number of unused resources. A button that opens the Resource Library follows.',
  },
  openResourceLibrary: {
    id: 'protocolBuilder.unusedAssetsIssue.openResourceLibrary',
    defaultMessage: 'Go to the Resource Library',
    description:
      'Button in the warning about unused resources in the Issues panel of the toolbar. It opens the Resource Library page, where the resources can be removed.',
  },
});

export const useUnusedAssetsIssueShown = () =>
  useEditorProtocol(unusedAssetsOf).count > 0;

/**
 * The warning about unused resources in the Issues panel, which can be read
 * from any page: it says how many there are and links to the Resource
 * Library, where they can be removed. Renders nothing when every resource is in use.
 */
const UnusedAssetsIssue = ({ onNavigate }: IssueNoteProps) => {
  const intl = useAppIntl();
  const { links } = useEditorHost();
  const { count } = useEditorProtocol(unusedAssetsOf);

  if (count === 0) {
    return null;
  }

  return (
    <Alert variant="warning">
      <AlertTitle>
        {intl.formatMessage(resourceUseMessages.unused, { count })}
      </AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          {intl.formatMessage(messages.issueDescription, { count })}
        </span>
        <Button asChild>
          <links.Link place={{ page: 'resources' }} onClick={onNavigate}>
            {intl.formatMessage(messages.openResourceLibrary)}
          </links.Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
};

export default UnusedAssetsIssue;
