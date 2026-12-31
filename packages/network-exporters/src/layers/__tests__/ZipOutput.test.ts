import { Effect, Fiber } from 'effect';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { OutputError } from '../../errors';
import type { OutputEntry } from '../../output';
import { Output } from '../../services/Output';
import { makeZipOutput } from '../ZipOutput';

const encoder = new TextEncoder();

async function* bytesOf(text: string): AsyncIterable<Uint8Array> {
  yield encoder.encode(text);
}

describe('makeZipOutput', () => {
  it('zips a single entry through the sink and the unzip yields the original bytes', async () => {
    const captured: { fileName: string; bytes: Uint8Array | null } = {
      fileName: '',
      bytes: null,
    };

    const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
      Effect.tryPromise({
        try: async () => {
          const chunks: Uint8Array[] = [];
          for await (const chunk of stream) chunks.push(chunk);
          const total = chunks.reduce((a, b) => a + b.length, 0);
          const bytes = new Uint8Array(total);
          let offset = 0;
          for (const c of chunks) {
            bytes.set(c, offset);
            offset += c.length;
          }
          captured.fileName = fileName;
          captured.bytes = bytes;
          return { key: fileName };
        },
        catch: (cause) => new OutputError({ cause }),
      });

    const program = Effect.gen(function* () {
      const out = yield* Output;
      const handle = yield* out.begin;
      const entry: OutputEntry = { name: 'hello.txt', data: bytesOf('world') };
      yield* out.writeEntry(handle, entry);
      return yield* out.end(handle);
    });

    const result = await Effect.runPromise(
      program.pipe(Effect.provide(makeZipOutput(sink))),
    );

    expect(captured.fileName).toMatch(/^networkCanvasExport-\d+\.zip$/);
    expect(captured.bytes).not.toBeNull();
    const bytes = captured.bytes;
    if (bytes === null) throw new Error('captured.bytes was null');
    const unzipped = unzipSync(bytes);
    const helloFile = unzipped['hello.txt'];
    if (!helloFile) throw new Error('hello.txt missing from zip');
    expect(new TextDecoder().decode(helloFile)).toBe('world');
    expect(result.key).toBe(captured.fileName);
  });

  it('round-trips two entries through the sink', async () => {
    const captured: { bytes: Uint8Array | null } = { bytes: null };

    const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
      Effect.tryPromise({
        try: async () => {
          const chunks: Uint8Array[] = [];
          for await (const chunk of stream) chunks.push(chunk);
          const total = chunks.reduce((a, b) => a + b.length, 0);
          const bytes = new Uint8Array(total);
          let offset = 0;
          for (const c of chunks) {
            bytes.set(c, offset);
            offset += c.length;
          }
          captured.bytes = bytes;
          return { key: fileName };
        },
        catch: (cause) => new OutputError({ cause }),
      });

    const program = Effect.gen(function* () {
      const out = yield* Output;
      const handle = yield* out.begin;
      yield* out.writeEntry(handle, { name: 'a.txt', data: bytesOf('alpha') });
      yield* out.writeEntry(handle, { name: 'b.txt', data: bytesOf('bravo') });
      return yield* out.end(handle);
    });

    await Effect.runPromise(program.pipe(Effect.provide(makeZipOutput(sink))));

    expect(captured.bytes).not.toBeNull();
    const bytes = captured.bytes;
    if (bytes === null) throw new Error('captured.bytes was null');
    const unzipped = unzipSync(bytes);
    const aFile = unzipped['a.txt'];
    if (!aFile) throw new Error('a.txt missing from zip');
    const bFile = unzipped['b.txt'];
    if (!bFile) throw new Error('b.txt missing from zip');
    expect(new TextDecoder().decode(aFile)).toBe('alpha');
    expect(new TextDecoder().decode(bFile)).toBe('bravo');
  });

  it('gives each run of begin an archive of its own', async () => {
    const archives: Uint8Array[] = [];
    const sink = (stream: AsyncIterable<Uint8Array>) =>
      Effect.tryPromise({
        try: async () => {
          const chunks: Uint8Array[] = [];
          for await (const chunk of stream) chunks.push(chunk);
          archives.push(Buffer.concat(chunks));
          return {};
        },
        catch: (cause) => new OutputError({ cause }),
      });

    // Both exports are open at once, and write a file of the same name.
    const program = Effect.gen(function* () {
      const out = yield* Output;
      const first = yield* out.begin;
      const second = yield* out.begin;
      yield* out.writeEntry(first, { name: 'a.txt', data: bytesOf('first') });
      yield* out.writeEntry(second, { name: 'a.txt', data: bytesOf('second') });
      yield* out.end(first);
      yield* out.end(second);
    });
    await Effect.runPromise(program.pipe(Effect.provide(makeZipOutput(sink))));

    expect(
      archives.map((bytes) =>
        Object.entries(unzipSync(bytes)).map(([name, content]) => [
          name,
          new TextDecoder().decode(content),
        ]),
      ),
    ).toEqual([[['a.txt', 'first']], [['a.txt', 'second']]]);
  });

  it('propagates a sink failure as OutputError', async () => {
    const sink = () =>
      Effect.fail(new OutputError({ cause: new Error('sink rejected') }));

    const program = Effect.gen(function* () {
      const out = yield* Output;
      const handle = yield* out.begin;
      yield* out.writeEntry(handle, {
        name: 'hello.txt',
        data: bytesOf('world'),
      });
      return yield* out.end(handle);
    });

    const exit = await Effect.runPromise(
      program.pipe(Effect.provide(makeZipOutput(sink)), Effect.result),
    );

    expect(exit._tag).toBe('Failure');
    if (exit._tag === 'Failure') {
      expect(exit.failure).toBeInstanceOf(OutputError);
    }
  });

  it.each([
    ['an identical name', 'a.csv', 'a.csv'],
    ['a name that differs only in case', 'Friend.csv', 'friend.csv'],
    [
      'a name that differs only in Unicode normalization',
      'caf\u00e9.csv',
      'cafe\u0301.csv',
    ],
  ])(
    'refuses %s instead of overwriting the first file',
    async (_, first, second) => {
      const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
        Effect.tryPromise({
          try: async () => {
            try {
              for await (const _chunk of stream) {
                // drain
              }
            } catch {
              // The failed write aborts the stream; only the write matters here.
            }
            return { key: fileName };
          },
          catch: (cause) => new OutputError({ cause }),
        });

      const program = Effect.gen(function* () {
        const out = yield* Output;
        const handle = yield* out.begin;
        yield* out.writeEntry(handle, { name: first, data: bytesOf('first') });
        return yield* Effect.result(
          out.writeEntry(handle, { name: second, data: bytesOf('second') }),
        );
      });

      const result = await Effect.runPromise(
        program.pipe(Effect.provide(makeZipOutput(sink))),
      );

      expect(result._tag).toBe('Failure');
      if (result._tag === 'Failure') {
        expect(result.failure).toBeInstanceOf(OutputError);
        expect(String(result.failure.cause)).toContain('already in it');
      }
    },
  );

  it('surfaces a throwing source iterable as OutputError without hanging end()', async () => {
    // Sink that drains chunks until the stream rejects (or completes).
    const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
      Effect.tryPromise({
        try: async () => {
          try {
            for await (const _chunk of stream) {
              // drain
            }
          } catch {
            // swallow - we want end() failure to come from writeEntry's error,
            // not from the sink rejecting first.
          }
          return { key: fileName };
        },
        catch: (cause) => new OutputError({ cause }),
      });

    async function* throwingSource(): AsyncIterable<Uint8Array> {
      yield encoder.encode('first');
      throw new Error('source exploded');
    }

    const program = Effect.gen(function* () {
      const out = yield* Output;
      const handle = yield* out.begin;
      const writeExit = yield* Effect.result(
        out.writeEntry(handle, { name: 'boom.txt', data: throwingSource() }),
      );
      expect(writeExit._tag).toBe('Failure');
      if (writeExit._tag === 'Failure') {
        expect(writeExit.failure).toBeInstanceOf(OutputError);
      }
      // end() must still complete (not hang) even though the stream was aborted.
      return yield* Effect.result(out.end(handle));
    });

    const endExit = await Effect.runPromise(
      program.pipe(Effect.provide(makeZipOutput(sink))),
    );
    // We don't care whether end() succeeds or fails - only that it resolves promptly.
    expect(['Failure', 'Success']).toContain(endExit._tag);
  });

  it('abort settles a sink awaiting more chunks instead of stranding it', async () => {
    // Without abort, a sink suspended on iterable.next() after an interrupted
    // pipeline would never settle, pinning every chunk it buffered.
    let sinkSettled = false;

    const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
      Effect.tryPromise({
        try: async () => {
          try {
            for await (const _chunk of stream) {
              // drain
            }
          } finally {
            sinkSettled = true;
          }
          return { key: fileName };
        },
        catch: (cause) => new OutputError({ cause }),
      });

    const program = Effect.gen(function* () {
      const out = yield* Output;
      const handle = yield* out.begin;
      yield* out.writeEntry(handle, { name: 'a.txt', data: bytesOf('a') });
      // No end(): simulate the pipeline being interrupted mid-write.
      yield* out.abort?.(handle) ?? Effect.void;
    });

    await Effect.runPromise(program.pipe(Effect.provide(makeZipOutput(sink))));
    // One macrotask beat for the rejected iterator promise to propagate.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sinkSettled).toBe(true);
  });

  it('abort stops the active entry producer and closes its source iterator', async () => {
    // Pipeline interruption cannot cancel an already-running appendEntry
    // promise; the producer must observe the abort itself, or it keeps
    // formatting the current (potentially huge) entry into a dead queue.
    let producerClosed = false;
    async function* endlessSource(): AsyncIterable<Uint8Array> {
      try {
        while (true) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          yield encoder.encode('chunk');
        }
      } finally {
        producerClosed = true;
      }
    }

    const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
      Effect.tryPromise({
        try: async () => {
          try {
            for await (const _chunk of stream) {
              // drain
            }
          } catch {
            // The abort rejects the stream; the sink's outcome is irrelevant
            // here.
          }
          return { key: fileName };
        },
        catch: (cause) => new OutputError({ cause }),
      });

    const program = Effect.gen(function* () {
      const out = yield* Output;
      const handle = yield* out.begin;
      const writeFiber = yield* Effect.forkChild(
        Effect.result(
          out.writeEntry(handle, {
            name: 'big.csv',
            data: endlessSource(),
          }),
        ),
      );
      yield* Effect.sleep(10);
      yield* out.abort?.(handle) ?? Effect.void;
      // The write must now settle instead of pumping the endless source.
      return yield* Fiber.join(writeFiber);
    });

    const writeExit = await Effect.runPromise(
      program.pipe(Effect.provide(makeZipOutput(sink))),
    );
    expect(writeExit._tag).toBe('Failure');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(producerClosed).toBe(true);
  });

  // Handles are recognised by identity, so a copy of a real session with the
  // same fields is as foreign as null.
  it.each<[string, (issued: unknown) => unknown]>([
    ['a copy of a handle it issued', (issued) => Object.assign({}, issued)],
    ['null', () => null],
    ['a string', () => 'handle'],
  ])(
    'refuses %s, and aborting it leaves the live export to finish',
    async (_label, foreignFrom) => {
      const captured: { bytes: Uint8Array | null } = { bytes: null };
      const sink = (stream: AsyncIterable<Uint8Array>, fileName: string) =>
        Effect.tryPromise({
          try: async () => {
            const chunks: Uint8Array[] = [];
            for await (const chunk of stream) chunks.push(chunk);
            const bytes = new Uint8Array(
              chunks.reduce((a, b) => a + b.length, 0),
            );
            let offset = 0;
            for (const c of chunks) {
              bytes.set(c, offset);
              offset += c.length;
            }
            captured.bytes = bytes;
            return { key: fileName };
          },
          catch: (cause) => new OutputError({ cause }),
        });

      const program = Effect.gen(function* () {
        const out = yield* Output;
        const issued = yield* out.begin;
        const foreign = foreignFrom(issued);

        const writeError = yield* Effect.flip(
          out.writeEntry(foreign, { name: 'x.txt', data: bytesOf('x') }),
        );
        const endError = yield* Effect.flip(out.end(foreign));
        yield* out.abort?.(foreign) ?? Effect.void;

        yield* out.writeEntry(issued, {
          name: 'kept.txt',
          data: bytesOf('kept'),
        });
        yield* out.end(issued);
        return { writeError, endError };
      });

      const { writeError, endError } = await Effect.runPromise(
        program.pipe(Effect.provide(makeZipOutput(sink))),
      );

      for (const error of [writeError, endError]) {
        expect(error).toBeInstanceOf(OutputError);
        expect(error.cause).toEqual(
          new Error('Handle was not issued by this zip output'),
        );
      }
      const bytes = captured.bytes;
      if (bytes === null) throw new Error('the live export never finished');
      const kept = unzipSync(bytes)['kept.txt'];
      if (!kept) throw new Error('kept.txt missing from zip');
      expect(new TextDecoder().decode(kept)).toBe('kept');
    },
  );
});
