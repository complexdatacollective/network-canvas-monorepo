import type { UploadTarget } from './actions.ts';

export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await blob.arrayBuffer(),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function assetSignature(
  protocol: Readonly<{ assetManifest?: Readonly<Record<string, unknown>> }>,
): string {
  return Object.keys(protocol.assetManifest ?? {})
    .toSorted()
    .join('|');
}

export const mb = (bytes: number) => (bytes / 1048576).toFixed(1);

type UploadAnswer = {
  ok?: boolean;
  error?: string;
  stored?: boolean;
  offset?: number;
};

export async function uploadFile(
  target: UploadTarget,
  blob: Blob,
  hash: string,
  name: string,
  onProgress: (sent: number) => void,
  send: typeof fetch = fetch,
): Promise<void> {
  let offset = 0;
  for (let guard = 0; guard < 100000; guard++) {
    const piece = blob.slice(offset, offset + target.chunkBytes);
    const form = new FormData();
    form.append('redcap_csrf_token', target.csrf);
    form.append('redcap_external_module_csrf_token', target.csrf);
    form.append('hash', hash);
    form.append('size', String(blob.size));
    form.append('offset', String(offset));
    form.append('name', name);
    form.append('chunk', piece, 'chunk');
    const res = await send(target.url, {
      method: 'POST',
      body: form,
      credentials: 'same-origin',
    });
    let body: UploadAnswer;
    try {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the answer of pages/resource-upload.php (ResourceTrait.php)
      body = (await res.json()) as UploadAnswer;
    } catch {
      throw new Error(
        'REDCap returned an error page instead of an answer. Ask your REDCap administrator to check the server log.',
      );
    }
    if (body.error) throw new Error(body.error);
    if (body.stored) return;
    offset = body.offset ?? offset + piece.size;
    onProgress(offset);
  }
  throw new Error('the upload did not finish.');
}
