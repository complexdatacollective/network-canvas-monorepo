import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { downloadProtocol } from '../downloadProtocol';

const saved: string[] = [];
const answer = (body: BodyInit | null, status = 200) =>
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(body, { status })));

describe('downloadProtocol', () => {
  beforeEach(() => {
    saved.length = 0;
    vi.useFakeTimers({ now: new Date(2026, 2, 4, 5, 6) });
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: () => 'blob:file',
        revokeObjectURL: () => undefined,
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves the file under the name of the protocol and the time', async () => {
    answer('file');
    expect(await downloadProtocol('/file', 'My study')).toEqual({
      status: 'downloaded',
    });
    await downloadProtocol('/file', 'My study.netcanvas');
    expect(saved).toEqual([
      'My_study-2026-03-04_05-06.netcanvas',
      'My_study-2026-03-04_05-06.netcanvas',
    ]);
  });

  it('says which files are missing, and saves nothing', async () => {
    const refusal = { status: 'missingFiles', names: ['people.csv'] };
    answer(JSON.stringify(refusal), 409);
    expect(await downloadProtocol('/file', 'My study')).toEqual(refusal);
    answer('no', 500);
    expect(await downloadProtocol('/file', 'My study')).toEqual({
      status: 'failed',
    });
    expect(saved).toEqual([]);
  });

  it('fails without a connection, also when it is lost during the download', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    expect(await downloadProtocol('/file', 'My study')).toEqual({
      status: 'failed',
    });
    answer(
      new ReadableStream({
        start: (controller) => controller.error(new TypeError('offline')),
      }),
    );
    expect(await downloadProtocol('/file', 'My study')).toEqual({
      status: 'failed',
    });
    expect(saved).toEqual([]);
  });
});
