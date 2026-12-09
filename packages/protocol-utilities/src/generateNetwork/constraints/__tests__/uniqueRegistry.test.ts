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
    registry.claim('node:person', 'band', 2, 'n1');
    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(true);

    registry.release('node:person', 'band', 'n1');

    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(false);
  });

  it('never refuses an entity the value that it holds itself', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2, 'n1');

    expect(registry.isTaken('node:person', 'band', 2, 'n1')).toBe(false);
    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(true);
  });

  it('holds one value for each entity in a slot, replacing its claim', () => {
    // An answer drawn again replaces the entity's claim.
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 1, 'n1');
    registry.claim('node:person', 'band', 2, 'n1');

    expect(registry.isTaken('node:person', 'band', 1, 'n2')).toBe(false);
    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(true);
    expect(registry.claimedCount('node:person', 'band', 'n2')).toBe(1);
  });

  it('keeps a value taken while another entity still holds it', () => {
    // Two entities can hold one value written from outside the registry.
    // Either giving it back leaves it taken for every other entity.
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2, 'n1');
    registry.claim('node:person', 'band', 2, 'n2');

    expect(registry.isTaken('node:person', 'band', 2, 'n1')).toBe(true);

    registry.release('node:person', 'band', 'n1');

    expect(registry.isTaken('node:person', 'band', 2, 'n1')).toBe(true);
    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(false);
    expect(registry.isTaken('node:person', 'band', 2, 'n3')).toBe(true);
  });

  it('keys categorical selections the same on release', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'tags', ['a', 'b'], 'n1');

    expect(registry.isTaken('node:person', 'tags', ['b', 'a'], 'n2')).toBe(
      true,
    );

    registry.release('node:person', 'tags', 'n1');

    expect(registry.isTaken('node:person', 'tags', ['a', 'b'], 'n2')).toBe(
      false,
    );
  });

  it('releases only within the scope and variable it was claimed under', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2, 'n1');
    registry.claim('node:place', 'band', 2, 'n1');
    registry.claim('node:person', 'rank', 2, 'n1');

    registry.release('node:person', 'band', 'n1');

    expect(registry.isTaken('node:place', 'band', 2, 'n2')).toBe(true);
    expect(registry.isTaken('node:person', 'rank', 2, 'n2')).toBe(true);
  });

  it('separates slots when colons make concatenated slot names equal', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:a', 'b:c', 2, 'n1');

    expect(registry.isTaken('node:a', 'b:c', 2, 'n2')).toBe(true);
    expect(registry.isTaken('node:a:b', 'c', 2, 'n2')).toBe(false);
    expect(registry.claimedCount('node:a', 'b:c', 'n2')).toBe(1);
    expect(registry.claimedCount('node:a:b', 'c', 'n2')).toBe(0);

    registry.claim('node:a:b', 'c', 2, 'n1');
    registry.release('node:a', 'b:c', 'n1');

    expect(registry.isTaken('node:a', 'b:c', 2, 'n2')).toBe(false);
    expect(registry.isTaken('node:a:b', 'c', 2, 'n2')).toBe(true);
    expect(registry.claimedCount('node:a:b', 'c', 'n2')).toBe(1);
  });

  it('ignores a release by an entity that holds nothing in the slot', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 2, 'n1');

    registry.release('node:person', 'band', 'n2');
    registry.release('node:person', 'unclaimed', 'n1');

    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(true);
  });

  it('counts the values that other entities hold, per slot', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 1, 'n1');
    registry.claim('node:person', 'band', 2, 'n2');
    registry.claim('node:person', 'band', 2, 'n3');
    registry.claim('node:person', 'rank', 1, 'n1');
    registry.claim('node:place', 'band', 1, 'n1');
    registry.reserve('node:person', 'band', 3);

    expect(registry.claimedCount('node:person', 'band', 'n4')).toBe(2);
    // An entity's own value is not counted unless another entity holds it.
    expect(registry.claimedCount('node:person', 'band', 'n1')).toBe(1);
    expect(registry.claimedCount('node:person', 'band', 'n2')).toBe(2);
    expect(registry.claimedCount('node:person', 'rank', 'n4')).toBe(1);
    expect(registry.claimedCount('node:person', 'unclaimed', 'n4')).toBe(0);

    registry.release('node:person', 'band', 'n1');

    expect(registry.claimedCount('node:person', 'band', 'n4')).toBe(1);
  });

  it('keeps a value reserved until every hold on it is given up', () => {
    // A prompt fixing a value holds it for the whole run while a roster stage
    // holds the same value only for its own draw. Ending the shorter hold must
    // not hand away a value the longer one still needs.
    const registry = new UniqueRegistry();
    registry.reserve('node:person', 'band', 2);
    registry.reserve('node:person', 'band', 2);

    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(true);

    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(false);
  });

  it('separates reservations when colons make concatenated slot names equal', () => {
    const registry = new UniqueRegistry();
    registry.reserve('node:a', 'b:c', 2);

    expect(registry.isReserved('node:a', 'b:c', 2, 'n1')).toBe(true);
    expect(registry.isReserved('node:a:b', 'c', 2, 'n1')).toBe(false);

    registry.reserve('node:a:b', 'c', 2);
    registry.unreserve('node:a', 'b:c', 2);

    expect(registry.isReserved('node:a', 'b:c', 2, 'n1')).toBe(false);
    expect(registry.isReserved('node:a:b', 'c', 2, 'n1')).toBe(true);
  });

  it('ignores an unreserve of a value nothing is holding', () => {
    const registry = new UniqueRegistry();
    registry.reserve('node:person', 'band', 2);

    registry.unreserve('node:person', 'band', 3);
    registry.unreserve('node:person', 'unheld', 2);
    registry.unreserve('node:person', 'band', 2);
    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(false);
  });

  it('holds back a value reserved for a later answer without taking it', () => {
    // A value drawn for an answer that a later stage may ask is not an
    // answer: no other entity is refused it, and it is not counted as one.
    const registry = new UniqueRegistry();
    registry.reserveFor('node:person', 'band', 2, 'n1');

    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(false);
    expect(registry.claimedCount('node:person', 'band', 'n2')).toBe(0);
    expect(registry.isReserved('node:person', 'band', 2, 'n2')).toBe(true);
    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(false);
    expect(registry.isReserved('node:person', 'band', 3, 'n2')).toBe(false);

    // Another entity's answer is taken for an entity that only reserves the
    // same value.
    registry.claim('node:person', 'band', 2, 'n2');

    expect(registry.isTaken('node:person', 'band', 2, 'n1')).toBe(true);
    expect(registry.isTaken('node:person', 'band', 2, 'n2')).toBe(false);
    expect(registry.claimedCount('node:person', 'band', 'n1')).toBe(1);
  });

  it('replaces a reservation for a later answer with the answer', () => {
    const registry = new UniqueRegistry();
    registry.reserveFor('node:person', 'band', 2, 'n1');
    registry.claim('node:person', 'band', 3, 'n1');

    expect(registry.isReserved('node:person', 'band', 2, 'n2')).toBe(false);
    expect(registry.isTaken('node:person', 'band', 3, 'n2')).toBe(true);

    registry.reserveFor('node:person', 'band', 4, 'n1');

    expect(registry.isTaken('node:person', 'band', 3, 'n2')).toBe(false);
    expect(registry.isReserved('node:person', 'band', 4, 'n2')).toBe(true);

    registry.release('node:person', 'band', 'n1');

    expect(registry.isReserved('node:person', 'band', 4, 'n2')).toBe(false);
  });

  it('keeps a value held back while another entity still reserves it', () => {
    const registry = new UniqueRegistry();
    registry.reserveFor('node:person', 'band', 2, 'n1');
    registry.reserveFor('node:person', 'band', 2, 'n2');

    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(true);

    registry.release('node:person', 'band', 'n2');

    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(false);
    expect(registry.isReserved('node:person', 'band', 2, 'n3')).toBe(true);
  });

  it('keeps reservations for later answers apart from holds of no entity', () => {
    // An unreserve that outnumbers the holds of no entity gives back nothing
    // that an entity reserved.
    const registry = new UniqueRegistry();
    registry.reserveFor('node:person', 'band', 2, 'n1');
    registry.reserve('node:person', 'band', 2);

    registry.unreserve('node:person', 'band', 2);
    registry.unreserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2, 'n2')).toBe(true);
    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(false);

    registry.reserve('node:person', 'band', 2);

    expect(registry.isReserved('node:person', 'band', 2, 'n1')).toBe(true);
  });

  it('counts the values that other entities hold as answers or reservations', () => {
    // A value drawn for a later answer may take no value that another entity
    // holds, either way, and walks past each of them once.
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 1, 'n1');
    registry.reserveFor('node:person', 'band', 2, 'n2');
    registry.reserveFor('node:person', 'band', 1, 'n3');

    expect(registry.isHeld('node:person', 'band', 1, 'n4')).toBe(true);
    expect(registry.isHeld('node:person', 'band', 2, 'n4')).toBe(true);
    expect(registry.isHeld('node:person', 'band', 2, 'n2')).toBe(false);
    expect(registry.isHeld('node:person', 'band', 3, 'n4')).toBe(false);
    expect(registry.heldCount('node:person', 'band', 'n4')).toBe(2);
    expect(registry.heldCount('node:person', 'band', 'n2')).toBe(1);
    expect(registry.heldCount('node:person', 'band', 'n3')).toBe(2);

    // A hold of no entity is not counted.
    registry.reserve('node:person', 'band', 4);

    expect(registry.isHeld('node:person', 'band', 4, 'n4')).toBe(false);
    expect(registry.heldCount('node:person', 'band', 'n4')).toBe(2);
  });

  it('puts back an answer or a reservation at a checkpoint', () => {
    const registry = new UniqueRegistry();
    registry.claim('node:person', 'band', 1, 'n1');
    registry.reserveFor('node:person', 'rank', 5, 'n1');
    const restore = registry.checkpoint('node:person', ['band', 'rank'], 'n1');

    registry.reserveFor('node:person', 'band', 2, 'n1');
    registry.claim('node:person', 'rank', 6, 'n1');
    restore();

    expect(registry.isTaken('node:person', 'band', 1, 'n2')).toBe(true);
    expect(registry.isReserved('node:person', 'band', 2, 'n2')).toBe(false);
    expect(registry.isReserved('node:person', 'rank', 5, 'n2')).toBe(true);
    expect(registry.isTaken('node:person', 'rank', 5, 'n2')).toBe(false);
    expect(registry.isTaken('node:person', 'rank', 6, 'n2')).toBe(false);
  });

  it('separates sequences when colons make concatenated slot names equal', () => {
    const registry = new UniqueRegistry();

    expect(registry.nextSeq('node:a', 'b:c')).toBe(0);
    expect(registry.nextSeq('node:a', 'b:c')).toBe(1);
    expect(registry.nextSeq('node:a:b', 'c')).toBe(0);
  });
});
