// The protocol's resources (images, video, rosters…) in REDCap: each file is
// stored once as a REDCap file, named by its SHA-256 (ResourceTrait.php).
// Saving sends only {resource id: SHA-256}; a file REDCap does not have yet is
// uploaded first, in pieces, as multipart form data. Opening Architect
// downloads only the files that this browser does not already hold.
import type {
  CurrentProtocol,
  ExtractedAsset,
} from '@codaco/protocol-validation';
import { getAssetById, saveProtocolAssets } from '~/utils/assetUtils';

import { call } from './host';

export type ResourceLink = {
  hash: string;
  size: number;
  type: string;
  url: string;
};
export type UploadTarget = { url: string; chunkBytes: number; csrf: string };

async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await blob.arrayBuffer(),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function assetSignature(protocol: CurrentProtocol): string {
  return Object.keys(protocol.assetManifest ?? {})
    .toSorted()
    .join('|');
}

const mb = (bytes: number) => (bytes / 1048576).toFixed(1);

/** Which resources of this project this browser holds, by id: {id: sha256}. */
const heldKey = (protocolId: string) => `nc-redcap-resources:${protocolId}`;
function held(protocolId: string): Record<string, string> {
  try {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written only by setHeld() below
    return JSON.parse(
      localStorage.getItem(heldKey(protocolId)) ?? '{}',
    ) as Record<string, string>;
  } catch {
    return {};
  }
}
function setHeld(protocolId: string, map: Record<string, string>) {
  localStorage.setItem(heldKey(protocolId), JSON.stringify(map));
}

export type DownloadStats = { files: number; bytes: number; kept: number };

/**
 * Puts the working copy's resources into Architect's resource storage before
 * Architect starts, downloading only those that this browser does not already
 * hold with the same content. Addresses are stable, so a file that was
 * downloaded before usually comes from the browser's cache.
 */
export async function downloadResources(
  resources: Record<string, ResourceLink>,
  names: Record<string, string>,
  protocolId: string,
): Promise<DownloadStats> {
  const have = held(protocolId);
  const stats: DownloadStats = { files: 0, bytes: 0, kept: 0 };
  const todo: [string, ResourceLink][] = [];
  for (const [id, r] of Object.entries(resources)) {
    if (have[id] === r.hash && (await getAssetById(id, protocolId))) {
      stats.kept += 1;
      continue;
    }
    todo.push([id, r]);
  }
  // A few at a time: a video is large, a roster is small.
  const queue = [...todo];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [id, r] = next;
      const res = await fetch(r.url, { credentials: 'same-origin' });
      if (!res.ok)
        throw new Error(`a resource could not be downloaded (${res.status}).`);
      const data = await res.blob();
      const asset: ExtractedAsset = { id, name: names[id] ?? id, data };
      await saveProtocolAssets([asset], protocolId);
      have[id] = r.hash;
      stats.files += 1;
      stats.bytes += data.size;
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  setHeld(protocolId, have);
  return stats;
}

/** Uploads one file in pieces; REDCap stores it once it has every piece. */
async function upload(
  target: UploadTarget,
  blob: Blob,
  hash: string,
  name: string,
  onProgress: (sent: number) => void,
) {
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
    const res = await fetch(target.url, {
      method: 'POST',
      body: form,
      credentials: 'same-origin',
    });
    let body: {
      ok?: boolean;
      error?: string;
      stored?: boolean;
      offset?: number;
    };
    try {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the answer of pages/resource-upload.php (ResourceTrait.php)
      body = (await res.json()) as typeof body;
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

export type UploadStats = { hashed: number; uploaded: number; bytes: number };

/**
 * The working copy's resources as {resource id: SHA-256}, after uploading
 * every file that REDCap does not have yet (one file at a time, in pieces).
 */
export async function uploadResources(
  protocol: CurrentProtocol,
  protocolId: string,
  target: UploadTarget,
  onProgress: (text: string) => void,
): Promise<{ map: Record<string, string>; stats: UploadStats }> {
  const map: Record<string, string> = {};
  const files: { id: string; blob: Blob; hash: string; name: string }[] = [];
  for (const [id, def] of Object.entries(protocol.assetManifest ?? {})) {
    if (def.type === 'apikey') continue;
    const asset = await getAssetById(id, protocolId);
    if (!asset || typeof asset.data === 'string') continue;
    const hash = await sha256Hex(asset.data);
    map[id] = hash;
    files.push({ id, blob: asset.data, hash, name: def.source || def.name });
  }
  const stats: UploadStats = { hashed: files.length, uploaded: 0, bytes: 0 };
  const { missing } = await call<{ missing: string[] }>('architect-have', {
    hashes: [...new Set(files.map((f) => f.hash))],
  });
  const wanted = new Set(missing);
  for (const f of files) {
    if (!wanted.has(f.hash)) continue;
    wanted.delete(f.hash);
    onProgress(`Uploading ${f.name} (${mb(f.blob.size)} MB)…`);
    await upload(target, f.blob, f.hash, f.name, (sent) =>
      onProgress(`Uploading ${f.name}: ${mb(sent)} of ${mb(f.blob.size)} MB…`),
    );
    stats.uploaded += 1;
    stats.bytes += f.blob.size;
  }
  // This browser holds exactly these files now.
  setHeld(protocolId, map);
  return { map, stats };
}
