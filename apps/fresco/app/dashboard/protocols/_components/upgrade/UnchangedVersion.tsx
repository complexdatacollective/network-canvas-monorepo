import { Radio } from 'lucide-react';
import type { ReactNode } from 'react';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import type { VersionSummary } from '~/lib/protocol-editing/viewModels';

/** The published version that an upgrade starts from. */
export type UpgradedVersion = Readonly<
  Pick<VersionSummary, 'rowId' | 'versionNumber' | 'isLive'> & {
    interviews: Pick<VersionSummary['interviews'], 'total'>;
  }
>;

// Only screen readers read it, so it is English in every language.
const contextLabel = 'Information';

const renderStrongChunks = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

/** Says that an upgrade does not affect the version and its interviews. */
export default function UnchangedVersion({
  message,
  version: { versionNumber, interviews },
}: Readonly<{ message: MessageDescriptor; version: UpgradedVersion }>) {
  const intl = useAppIntl();
  return (
    <Alert variant="success" icon={Radio} contextLabel={contextLabel}>
      <AlertDescription>
        {intl.formatMessage(message, {
          version: versionNumber,
          count: interviews.total,
          strong: renderStrongChunks,
        })}
      </AlertDescription>
    </Alert>
  );
}
