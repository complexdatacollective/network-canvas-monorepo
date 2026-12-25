import type {
  EditorPreview,
  PreviewLaunch,
} from '@codaco/protocol-builder/host/editorHost';
import { openPreviewWindow } from '@codaco/protocol-builder/preview/openPreviewWindow';
import { versionOfSource } from '~/lib/protocol-editing/versionOfSource';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import type { FrescoPreviewPayload } from './frescoPreviewPayload';

/** The server can need some seconds for the first page after a pause. */
const HANDSHAKE_TIMEOUT_MS = 30_000;

/** Opens previews of one draft or version. Call it from the click itself. */
export const createPreviewOpener = ({
  summary: { lineageId, versions },
  source,
}: Readonly<{
  summary: Pick<ProtocolSummary, 'lineageId' | 'versions'>;
  source: SourceId;
}>): EditorPreview['open'] => {
  const payloadOf = (launch: PreviewLaunch): FrescoPreviewPayload => ({
    ...launch,
    type: 'preview:payload',
    lineageId,
    source,
    version: versionOfSource(source, versions),
  });
  return (launch) =>
    openPreviewWindow({
      url: '/preview',
      payload:
        launch instanceof Promise
          ? launch.then((found) => found && payloadOf(found))
          : payloadOf(launch),
      timeoutMs: HANDSHAKE_TIMEOUT_MS,
    });
};
