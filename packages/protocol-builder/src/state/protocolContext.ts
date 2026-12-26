import { useQueries, useQuery } from '@tanstack/react-query';
import { Redacted } from 'effect';
import { useCallback } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import {
  protocolContextFromSections,
  type ProtocolBuilderProtocolContext,
} from '../protocol-context.ts';
import { useProtocolBuilderContext } from './context.ts';
import type { CachedSection } from './hooks.ts';
import {
  overlaySections,
  useStagedCodebook,
  type StagedCodebook,
} from './stagedCodebook.ts';

const NO_SECTIONS: readonly ProtocolSectionId[] = Object.freeze([]);

export type ProtocolSections = Readonly<Record<string, SectionDoc>>;

/**
 * How far a reader of the WHOLE protocol has got.
 *
 * Three answers rather than "the sections so far", because for such a reader a
 * partial protocol is not a smaller one but a wrong one — a stage still on its
 * way reads as a stage the protocol does not have — and because a read that
 * FAILED never becomes a read that is still coming. Nothing here retries past
 * the query's own attempts and nothing refetches, so a reader told only
 * "not yet" would wait for ever.
 */
export type ProtocolReading =
  | Readonly<{ status: 'reading' }>
  | Readonly<{ status: 'unreadable' }>
  | Readonly<{ status: 'read'; sections: ProtocolSections }>;

const STILL_READING: ProtocolReading = Object.freeze({ status: 'reading' });
const UNREADABLE: ProtocolReading = Object.freeze({ status: 'unreadable' });

/**
 * One reading of the protocol: its sections, the read model parsed from them,
 * and how far a reader of the whole protocol has got.
 *
 * A class rather than a plain record because `useQueries` passes whatever
 * `combine` returns through the query layer's structural sharing, which walks
 * plain objects and arrays and hands anything else back as it is. A plain
 * record was walked in full — every section and the whole parsed protocol —
 * by every reader on every render, because the `combine` below is a new
 * function each render. `READINGS` already gives every reader the same record
 * for the same revisions, which is the identity that walk was there to keep.
 */
class ProtocolDerivation {
  readonly sections: ProtocolSections;
  readonly context: ProtocolBuilderProtocolContext;
  readonly reading: ProtocolReading;

  constructor(
    parts: Readonly<{
      sections: ProtocolSections;
      context: ProtocolBuilderProtocolContext;
      reading: ProtocolReading;
    }>,
  ) {
    this.sections = parts.sections;
    this.context = parts.context;
    this.reading = parts.reading;
  }
}

/**
 * The last few readings of the protocol, keyed by the revisions they were made
 * from.
 *
 * Two things depend on this rather than on a hook's own memo. The reading has
 * to be the SAME object for every reader at a given set of revisions, because
 * it is what keeps each reader's answer the same object from one render to the
 * next: nothing downstream compares it by content. And the derivation parses
 * every section against the protocol schema, which a dozen components ask for
 * on one page.
 *
 * More than one entry because two readers can render against different
 * revisions inside one commit: a component that has not re-rendered since the
 * last revision is still reading the previous one.
 */
const READINGS = new Map<string, ProtocolDerivation>();
const READING_LIMIT = 4;

/**
 * The reading made last, and what it was made from, so that the many readers
 * that mount together with the same cached sections are given it by comparing
 * each section rather than by building and sorting its key again.
 */
let lastReading:
  | Readonly<{
      ids: readonly ProtocolSectionId[];
      data: readonly (CachedSection | undefined)[];
      failed: boolean;
      listed: boolean;
      derivation: ProtocolDerivation;
    }>
  | undefined;

const sameAsLastReading = (
  results: readonly Readonly<{ data?: CachedSection; isError: boolean }>[],
  ids: readonly ProtocolSectionId[],
  list: Readonly<{ listed: boolean; failed: boolean }>,
): ProtocolDerivation | undefined => {
  if (
    lastReading === undefined ||
    lastReading.ids !== ids ||
    lastReading.listed !== list.listed ||
    lastReading.failed !== list.failed ||
    lastReading.data.length !== results.length
  ) {
    return undefined;
  }
  for (const [index, result] of results.entries()) {
    if (result.isError || result.data !== lastReading.data[index]) {
      return undefined;
    }
  }
  return lastReading.derivation;
};

function reading(
  results: readonly Readonly<{ data?: CachedSection; isError: boolean }>[],
  ids: readonly ProtocolSectionId[],
  list: Readonly<{ listed: boolean; failed: boolean }>,
): ProtocolDerivation {
  const same = sameAsLastReading(results, ids, list);
  if (same !== undefined) return same;
  const derivation = readingByRevisions(results, ids, list);
  lastReading = {
    ids,
    data: results.map((result) => result.data),
    failed: list.failed,
    listed: list.listed,
    derivation,
  };
  return derivation;
}

function readingByRevisions(
  results: readonly Readonly<{ data?: CachedSection; isError: boolean }>[],
  ids: readonly ProtocolSectionId[],
  list: Readonly<{ listed: boolean; failed: boolean }>,
): ProtocolDerivation {
  const sections: Record<string, SectionDoc> = {};
  const parts: string[] = [];
  let failed = list.failed;
  for (const [index, result] of results.entries()) {
    if (result.isError) failed = true;
    const id = ids[index];
    if (id === undefined || result.data === undefined) continue;
    sections[id] = Redacted.value(result.data.document);
    parts.push(`${id}\u0000${result.data.revision.contentHash}`);
  }
  // Escaped rather than written as themselves: two control characters in
  // the source make this a binary file to git and to every tool that reads
  // a diff of it.
  //
  // How many sections were LISTED is part of the key as well as which of them
  // have been read, so a reading that is still waiting on half the protocol is
  // never served the entry a complete reading of those same sections made.
  const revisions = [
    failed ? 'x' : 'o',
    list.listed ? '1' : '0',
    ids.length,
    ...parts.toSorted(),
  ].join('\u0001');

  const cached = READINGS.get(revisions);
  if (cached !== undefined) return cached;
  const complete = list.listed && parts.length === ids.length;
  const derived = new ProtocolDerivation({
    sections,
    context: protocolContextFromSections(sections),
    // A failed read wins over a partial one: the section it was for is not on
    // its way any more.
    reading: failed
      ? UNREADABLE
      : complete
        ? { status: 'read', sections }
        : STILL_READING,
  });
  READINGS.set(revisions, derived);
  for (const key of READINGS.keys()) {
    if (READINGS.size <= READING_LIMIT) break;
    READINGS.delete(key);
  }
  return derived;
}

/**
 * The readings made with a stage editor's codebook changes laid over them,
 * by the reading and the changes they were made from: the same changes over
 * the same reading are the same derivation, for the reason `READINGS` keeps
 * one per set of revisions.
 */
const OVERLAID = new WeakMap<
  ProtocolDerivation,
  WeakMap<StagedCodebook, ProtocolDerivation>
>();

/**
 * A reading with the open stage editor's codebook changes laid over it (see
 * `StagedCodebookStore`), so everything inside the editor sees the codebook
 * the researcher has made — a type they invented, the rules they set — before
 * any of it is saved.
 */
function overlaid(
  derivation: ProtocolDerivation,
  staged: StagedCodebook,
): ProtocolDerivation {
  if (Object.keys(staged).length === 0) return derivation;
  const known = OVERLAID.get(derivation)?.get(staged);
  if (known !== undefined) return known;
  const sections = overlaySections(staged, derivation.sections);
  const derived = new ProtocolDerivation({
    sections,
    context: protocolContextFromSections(sections),
    reading:
      derivation.reading.status === 'read'
        ? { status: 'read', sections }
        : derivation.reading,
  });
  const byChanges =
    OVERLAID.get(derivation) ??
    new WeakMap<StagedCodebook, ProtocolDerivation>();
  byChanges.set(staged, derived);
  OVERLAID.set(derivation, byChanges);
  return derived;
}

function useReading(): ProtocolDerivation {
  return overlaid(useProtocolReadingOf(), useStagedCodebook());
}

function useProtocolReadingOf(): ProtocolDerivation {
  const { protocolId, adapter } = useProtocolBuilderContext();
  const { data: list, isError: listFailed } = useQuery(
    adapter.rpcQuery('ListSections', { protocolId }),
  );
  const ids = list?.sectionIds ?? NO_SECTIONS;
  const listed = list !== undefined;

  // Kept the same function while the list is unchanged: `useQueries` runs a
  // new `combine` again on every render, and every component that reads the
  // protocol renders this, so a closure made each render repeated the
  // reading of every section in each of them.
  const combine = useCallback(
    (
      results: readonly Readonly<{ data?: CachedSection; isError: boolean }>[],
    ) => reading(results, ids, { listed, failed: listFailed }),
    [ids, listed, listFailed],
  );

  return useQueries({
    queries: ids.map((id) =>
      adapter.rpcQuery('GetSection', { protocolId, sectionId: id }),
    ),
    combine,
  });
}

/**
 * Every section of the open protocol, as the cache currently holds them.
 *
 * The subscription is the reading component's own — the stage editor's form
 * holds none for its children — so a component that reads another section calls
 * this, or one of the narrower readers beside it, where it renders.
 */
export function useProtocolSections(): ProtocolSections {
  return useReading().sections;
}

/**
 * The protocol as a whole, for a reader that needs all of it or none: what to
 * validate, what to assemble, which screen to open on, which position in the
 * interview a control is pointing at.
 *
 * A reader of one section, or of a family of them, wants
 * `useProtocolSections` and whatever it has.
 */
export function useProtocolReading(): ProtocolReading {
  return useReading().reading;
}

/**
 * The protocol as the host stores it, WITHOUT the open stage editor's
 * codebook changes laid over it: what the editor's check of a draft starts
 * from, laying those changes over it itself, so that the stored protocol it
 * compares the draft with and the draft are built from the same sections.
 */
export function useStoredProtocolReading(): ProtocolReading {
  return useProtocolReadingOf().reading;
}

/**
 * The tolerant read model of the protocol: its codebook, asset manifest and
 * ordered stages, with whatever could not be read reported rather than thrown.
 */
export function useProtocolContext(): ProtocolBuilderProtocolContext {
  return useReading().context;
}
