import { describe, expect, it } from 'vitest';

import {
  assertCompressedSizeWithinLimit,
  MAX_COMPRESSED_BYTES,
  NetcanvasTooLargeError,
} from '@codaco/protocol-builder-core/protocolFile/sizeGuard';
import {
  MalformedNetcanvasError,
  MigrationNotPossibleError,
} from '@codaco/protocol-validation';

import {
  describeImportFailure,
  getImportFailureKind,
  openFailureText,
} from '../importFailureText.ts';

const PROTOCOL = openFailureText('protocol', 'Example app');
const PROTOCOL_SENTENCE = 'Example app could not open this protocol.';
const TEMPLATE = openFailureText('template', 'Example app');
const TEMPLATE_SENTENCE = 'Example app could not open this template.';

/**
 * The regression gate for the filed leak: nothing a dialog LEADS with may
 * contain the archive library's name or documentation URL, its
 * central-directory wording, an internal filename, a JSON parser's cursor
 * position, or schema-version arithmetic.
 */
const IMPLEMENTATION_DETAIL =
  /jszip|stuk\.github\.io|central directory|protocol\.json|JSON at position|position \d+|schemaVersion|\d+ -> \d+/i;

describe('describeImportFailure', () => {
  it('describes a malformed archive without repeating the library that rejected it', () => {
    const jszipRejection = new Error(
      "Can't find end of central directory : is this a zip file ? If it is, see https://stuk.github.io/jszip/documentation/howto/read_zip.html",
    );
    const { message } = describeImportFailure(
      new MalformedNetcanvasError(
        'not-an-archive',
        'The file could not be read as a .netcanvas archive',
        { cause: jszipRejection },
      ),
      PROTOCOL,
    );

    expect(message).not.toMatch(IMPLEMENTATION_DETAIL);
    expect(message).toContain('Network Canvas protocol');
  });

  it('keeps the underlying wording, including the cause chain, for technical details', () => {
    // The application may run offline, or with exception reporting off. Without
    // this a researcher would have nothing to quote when asking for help.
    const jszipRejection = new Error(
      "Can't find end of central directory : is this a zip file ?",
    );
    const { detail } = describeImportFailure(
      new MalformedNetcanvasError('not-an-archive', 'archive unreadable', {
        cause: jszipRejection,
      }),
      PROTOCOL,
    );

    expect(detail).toContain('archive unreadable');
    expect(detail).toContain('Caused by:');
    expect(detail).toContain('central directory');
  });

  it('does not spin on a self-referential cause chain', () => {
    const looping = new Error('outer');
    looping.cause = looping;

    const { detail } = describeImportFailure(looping, PROTOCOL);

    expect(detail).toBe('outer');
  });

  it('describes a migration failure rather than the version arithmetic', () => {
    const { message } = describeImportFailure(
      new MigrationNotPossibleError(5, 8),
      PROTOCOL,
    );

    expect(message).not.toMatch(IMPLEMENTATION_DETAIL);
    expect(message).not.toBe(PROTOCOL_SENTENCE);
  });

  it('gives both sizes of a file that is too large', () => {
    const refusal = (() => {
      try {
        assertCompressedSizeWithinLimit(MAX_COMPRESSED_BYTES + 1024 * 1024);
      } catch (error) {
        return error;
      }
      return undefined;
    })();
    expect(describeImportFailure(refusal, PROTOCOL).message).toBe(
      'This protocol file is too large to open (501 MB). The maximum supported size is 500 MB.',
    );
    expect(getImportFailureKind(refusal)).toBe('tooLarge');

    const expanded = new NetcanvasTooLargeError(
      'expanded',
      2048 * 1024 * 1024,
      1024 * 1024 * 1024,
    );
    const { message, detail } = describeImportFailure(expanded, PROTOCOL);
    expect(message).toBe(
      'This protocol file expands to more data than can be opened safely (2,048 MB). It may be corrupt. The maximum supported size is 1,024 MB.',
    );
    expect(detail).toBe(message);
  });

  it("uses the caller's own default for an unrecognised failure", () => {
    expect(describeImportFailure(new Error('boom'), PROTOCOL).message).toBe(
      PROTOCOL_SENTENCE,
    );
    expect(describeImportFailure('thrown as a string', TEMPLATE).message).toBe(
      TEMPLATE_SENTENCE,
    );
  });

  it('never claims a file is damaged when nothing said so', () => {
    // A bundled template is never read from a file, and an unrecognised
    // internal failure is not evidence of corruption. Sending a researcher
    // looking for a backup they do not need is its own harm.
    //
    // Asserted through `describeImportFailure`, not against the copy constants
    // alone: what a researcher reads is this function's output, so a constants
    // -only check would miss a future branch that answered an unrecognised
    // failure with damage wording of its own.
    const unrecognised: unknown[] = [
      new Error('boom'),
      new TypeError("Cannot read properties of undefined (reading 'stages')"),
      new DOMException('aborted', 'AbortError'),
      'thrown as a string',
      undefined,
    ];

    for (const [fallback, sentence] of [
      [PROTOCOL, PROTOCOL_SENTENCE],
      [TEMPLATE, TEMPLATE_SENTENCE],
    ] as const) {
      expect(sentence).not.toMatch(/damaged|corrupt|incomplete/i);

      for (const error of unrecognised) {
        const { message } = describeImportFailure(error, fallback);
        expect(message).toBe(sentence);
      }
    }
  });
});
