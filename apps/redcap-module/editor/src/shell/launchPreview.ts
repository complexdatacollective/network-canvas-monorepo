import { Predicate } from 'effect';

import type { ProtocolPayload } from '../../../host/src/prepareProtocol.ts';
import {
  isPreviewReady,
  type PreviewOptions,
  type PreviewPayload,
} from '../../../host/src/preview.ts';
import type { RedcapResourceStore } from '../host/resources.ts';
import type { Names } from '../redcap/names.ts';

const CLOSED_POLL_MS = 1000;

export function launchPreview({
  protocol,
  protocolId,
  names,
  resources,
  options,
}: Readonly<{
  protocol: Readonly<Record<string, unknown>>;
  protocolId: string;
  names: Names;
  resources: Pick<RedcapResourceStore, 'links'>;
  options: PreviewOptions;
}>): 'opened' | 'blocked' {
  const popup = window.open(
    new URL('../app/index.html?preview', window.location.href),
    '_blank',
  );
  if (!popup) return 'blocked';

  const assets = resources.links(
    Predicate.isObject(protocol.assetManifest) ? protocol.assetManifest : {},
  );
  const payload: ProtocolPayload = {
    name:
      typeof protocol.name === 'string' && protocol.name !== ''
        ? protocol.name
        : 'Protocol',
    id: `preview:${protocolId}`,
    protocol: JSON.stringify(protocol),
    names,
    assets,
  };
  const message: PreviewPayload = {
    type: 'nc-preview:payload',
    payload,
    options,
  };
  const origin = window.location.origin;

  const onMessage = (event: MessageEvent) => {
    if (event.source !== popup || event.origin !== origin) return;
    if (!isPreviewReady(event.data)) return;
    popup.postMessage(message, origin);
  };
  const closedPoll = setInterval(() => {
    if (!popup.closed) return;
    clearInterval(closedPoll);
    window.removeEventListener('message', onMessage);
  }, CLOSED_POLL_MS);
  window.addEventListener('message', onMessage);
  return 'opened';
}
