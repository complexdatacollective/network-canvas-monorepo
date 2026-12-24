import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  declaredUncompressedTotal,
  loadGuardedNetcanvas,
  MAX_COMPRESSED_BYTES,
  MAX_UNCOMPRESSED_BYTES,
  NetcanvasTooLargeError,
} from '../sizeGuard.ts';

const buildZip = async (
  entries: Record<string, string>,
): Promise<Uint8Array> => {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(entries)) {
    zip.file(name, content);
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
};

describe('loadGuardedNetcanvas', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads a normally sized archive and returns the zip', async () => {
    const data = await buildZip({ 'protocol.json': '{"schemaVersion":8}' });
    const zip = await loadGuardedNetcanvas(data);
    const protocol = await zip.file('protocol.json')?.async('string');
    expect(protocol).toBe('{"schemaVersion":8}');
  });

  it('rejects a file above the compressed size cap before parsing', async () => {
    // Fake a buffer that only reports an oversized length; loadAsync is never
    // reached because the compressed guard fires first.
    const oversized = { byteLength: MAX_COMPRESSED_BYTES + 1 } as Uint8Array;
    const refusal = loadGuardedNetcanvas(oversized);
    await expect(refusal).rejects.toBeInstanceOf(NetcanvasTooLargeError);
    await expect(refusal).rejects.toMatchObject({
      code: 'compressed',
      size: 500,
      maximum: 500,
      message:
        'This protocol file is too large to open (500 MB). The maximum supported size is 500 MB.',
    });
  });

  it('reads each entry’s declared uncompressed size from the central directory', async () => {
    // A highly compressible payload: the archive is tiny on disk but the central
    // directory declares the full uncompressed size. This is the signal used to
    // detect a deflate bomb before any entry is inflated.
    const payload = '0'.repeat(500_000);
    const data = await buildZip({
      'protocol.json': '{"schemaVersion":8}',
      'assets/bomb.bin': payload,
    });

    expect(data.byteLength).toBeLessThan(payload.length); // compressed far smaller

    const zip = await JSZip.loadAsync(data);
    const total = declaredUncompressedTotal(zip);
    // Declared total reflects the uncompressed bytes, not the tiny archive size.
    expect(total).toBeGreaterThanOrEqual(payload.length);
  });

  it('loadGuardedNetcanvas rejects when the declared uncompressed total exceeds the cap', async () => {
    // Load a real tiny zip, then override its central-directory report so the
    // declared uncompressed size crosses the cap. This exercises the full
    // loadGuardedNetcanvas path (loadAsync + declaredUncompressedTotal + cap
    // check) rather than declaredUncompressedTotal in isolation.
    const realZip = await JSZip.loadAsync(
      await buildZip({ 'protocol.json': '{"schemaVersion":8}' }),
    );
    vi.spyOn(realZip, 'forEach').mockImplementation((cb) => {
      cb('assets/bomb.bin', {
        dir: false,
        _data: { uncompressedSize: MAX_UNCOMPRESSED_BYTES + 1 },
      } as unknown as JSZip.JSZipObject);
    });
    vi.spyOn(JSZip, 'loadAsync').mockResolvedValue(realZip);

    const refusal = loadGuardedNetcanvas(
      await buildZip({ 'protocol.json': '{"schemaVersion":8}' }),
    );
    await expect(refusal).rejects.toBeInstanceOf(NetcanvasTooLargeError);
    await expect(refusal).rejects.toMatchObject({
      code: 'expanded',
      size: 1024,
      maximum: 1024,
      message:
        'This protocol file expands to more data than can be opened safely (1,024 MB). It may be corrupt. The maximum supported size is 1,024 MB.',
    });
  });
});
