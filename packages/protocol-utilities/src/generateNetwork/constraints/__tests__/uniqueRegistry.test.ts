import { describe, expect, it } from 'vitest';

import { UniqueRegistry, valueKey } from '../uniqueRegistry.ts';

describe('valueKey', () => {
  it('keys two orderings of one categorical selection the same', () => {
    expect(valueKey(['b', 'a'])).toBe(valueKey(['a', 'b']));
  });

  it('keys two orderings the same even when a collation ignores the difference', () => {
    // A soft hyphen is ignorable under `localeCompare`, which reports 0 for
    // these two strings; a stable sort then leaves each array in the order it
    // arrived in, and the multiset comparison the runtime makes is lost.
    const selection = ['a', 'a' + String.fromCodePoint(0xad)];

    expect(valueKey(selection.toReversed())).toBe(valueKey(selection));
  });

  it('keys different selections differently', () => {
    expect(valueKey(['a', 'b'])).not.toBe(valueKey(['a', 'c']));
  });

  it('keys two text answers that differ only by the spaces at either end the same, as the runtime compares them', () => {
    expect(valueKey('jane@example.com ')).toBe(valueKey('jane@example.com'));
    expect(valueKey(' jane@example.com')).toBe(valueKey('jane@example.com'));
    expect(valueKey('jane@example.org')).not.toBe(valueKey('jane@example.com'));
  });
});

describe('UniqueRegistry', () => {
  it('gives a released value back to its slot', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2);
    expect(registry.isTaken('node:person', 'band', 2)).toBe(true);

    registry.release('node:person', 'band', 2);

    expect(registry.isTaken('node:person', 'band', 2)).toBe(false);
  });

  it('releases by the same key it claimed, whatever the ordering', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'tags', ['a', 'b']);

    registry.release('node:person', 'tags', ['b', 'a']);

    expect(registry.isTaken('node:person', 'tags', ['a', 'b'])).toBe(false);
  });

  it('leaves an equal value held in another slot alone', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2);
    registry.claim('node:place', 'band', 2);
    registry.claim('node:person', 'rank', 2);

    registry.release('node:person', 'band', 2);

    expect(registry.isTaken('node:place', 'band', 2)).toBe(true);
    expect(registry.isTaken('node:person', 'rank', 2)).toBe(true);
  });

  it('separates claims when colons make concatenated slot names equal', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:a', 'b:c', 2);

    expect(registry.isTaken('node:a', 'b:c', 2)).toBe(true);
    expect(registry.isTaken('node:a:b', 'c', 2)).toBe(false);
    expect(registry.claimedCount('node:a', 'b:c')).toBe(1);
    expect(registry.claimedCount('node:a:b', 'c')).toBe(0);

    registry.claim('node:a:b', 'c', 2);
    registry.release('node:a', 'b:c', 2);

    expect(registry.isTaken('node:a', 'b:c', 2)).toBe(false);
    expect(registry.isTaken('node:a:b', 'c', 2)).toBe(true);
    expect(registry.claimedCount('node:a:b', 'c')).toBe(1);
  });

  it('ignores a release of a value the slot never issued', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2);

    registry.release('node:person', 'band', 3);
    registry.release('node:person', 'unclaimed', 2);

    expect(registry.isTaken('node:person', 'band', 2)).toBe(true);
  });

  it('counts a slot’s claims, per slot, and forgets a released one', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 1);
    registry.claim('node:person', 'band', 2);
    registry.claim('node:person', 'band', 2);
    registry.claim('node:person', 'rank', 1);
    registry.claim('node:place', 'band', 1);
    registry.reserve('node:person', 'band', 3);

    expect(registry.claimedCount('node:person', 'band')).toBe(2);
    expect(registry.claimedCount('node:person', 'rank')).toBe(1);
    expect(registry.claimedCount('node:person', 'unclaimed')).toBe(0);

    registry.release('node:person', 'band', 2);

    expect(registry.claimedCount('node:person', 'band')).toBe(1);
  });

  it('keeps a value reserved until every hold on it is given up', () => {
    // A prompt fixing a value holds it for the whole run while a roster stage
    // holds the same value only for its own draw. Ending the shorter hold must
    // not hand away a value the longer one still needs.
    const registry = new UniqueRegistry();
    registry.reserve('node:person', 'band', 2);
    registry.reserve('node:person', 'band', 2);

    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2)).toBe(true);

    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2)).toBe(false);
  });

  it('separates reservations when colons make concatenated slot names equal', () => {
    const registry = new UniqueRegistry();
    registry.reserve('node:a', 'b:c', 2);

    expect(registry.isReserved('node:a', 'b:c', 2)).toBe(true);
    expect(registry.isReserved('node:a:b', 'c', 2)).toBe(false);

    registry.reserve('node:a:b', 'c', 2);
    registry.unreserve('node:a', 'b:c', 2);

    expect(registry.isReserved('node:a', 'b:c', 2)).toBe(false);
    expect(registry.isReserved('node:a:b', 'c', 2)).toBe(true);
  });

  it('ignores an unreserve of a value nothing is holding', () => {
    const registry = new UniqueRegistry();
    registry.reserve('node:person', 'band', 2);

    registry.unreserve('node:person', 'band', 3);
    registry.unreserve('node:person', 'unheld', 2);
    registry.unreserve('node:person', 'band', 2);
    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2)).toBe(false);
  });

  it('separates sequences when colons make concatenated slot names equal', () => {
    const registry = new UniqueRegistry();

    expect(registry.nextSeq('node:a', 'b:c')).toBe(0);
    expect(registry.nextSeq('node:a', 'b:c')).toBe(1);
    expect(registry.nextSeq('node:a:b', 'c')).toBe(0);
  });
});
