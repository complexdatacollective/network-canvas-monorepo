import { Radio } from 'lucide-react';
import type { ReactNode } from 'react';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { VersionSummary } from '~/lib/protocol-editing/viewModels';

/** The published version that an upgrade starts from. */
export type UpgradedVersion = Readonly<
  Pick<VersionSummary, 'rowId' | 'versionNumber' | 'isLive'> & {
    interviews: Pick<VersionSummary['interviews'], 'total'>;
  }
>;

const renderStrongChunks = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

/** Says that an upgrade does not affect the version and its interviews. */
export default function UnchangedVersion({
  message,
  version: { versionNumber, interviews },
}: Readonly<{ message: MessageDescriptor; version: UpgradedVersion }>) {
  const intl = useAppIntl();
  return (
    <div className="bg-success/10 mb-6 flex items-start gap-3 rounded-sm px-5 py-3">
      <Radio aria-hidden className="text-success mt-0.5 size-5 shrink-0" />
      <p className="min-w-0 flex-1">
        {intl.formatMessage(message, {
          version: versionNumber,
          count: interviews.total,
          strong: renderStrongChunks,
        })}
      </p>
    </div>
  );
}
