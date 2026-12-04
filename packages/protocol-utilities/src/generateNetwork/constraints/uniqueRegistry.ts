import type { VariableValue } from '@codaco/shared-consts';

/**
 * Serialise a value into a comparison key. Arrays of primitives are sorted
 * first, because the runtime's `isMatchingValue` compares categorical
 * selections as an order-insensitive multiset — two orderings of the same
 * options are the same value and must not both be issued.
 *
 * A string is keyed without the spaces at either end, because the runtime
 * compares a text answer without them (fresco-ui's `coerceToVariableType`):
 * 'a' and 'a ' are the same answer there.
 *
 * Exported because `differentFrom` must judge sameness by the same rule:
 * comparing raw JSON would call ['a','b'] and ['b','a'] different, and the
 * runtime would then reject the value the generator thought was fine.
 */
export function valueKey(value: VariableValue): string {
  if (Array.isArray(value)) {
    const primitives = value.every(
      (item) =>
        typeof item === 'string' ||
        typeof item === 'number' ||
        typeof item === 'boolean',
    );
    if (primitives) {
      // Compared by codepoint, not collation: `localeCompare` reports 0 for
      // strings that differ only by an ignorable character (a soft hyphen,
      // say), and a stable sort then leaves those in whichever order they
      // arrived in — so two orderings of one selection would key differently.
      return JSON.stringify(
        value.toSorted((a, b) => {
          const left = `${typeof a}:${String(a)}`;
          const right = `${typeof b}:${String(b)}`;
          if (left < right) return -1;
          return left > right ? 1 : 0;
        }),
      );
    }
  }
  if (typeof value === 'string') return JSON.stringify(value.trim());
  return JSON.stringify(value ?? null);
}

/**
 * The values that each `unique` slot has issued, and which entity holds each.
 *
 * A slot holds at most one value for each entity (a node, edge or ego id):
 * the value that the entity holds in the slot's variable, or, while a later
 * stage may still ask that variable, the value that the draw left for it
 * (`presentConstraints`). Claiming a value for an entity replaces whatever the entity
 * held in the slot, so an answer that is drawn again, cleared or overwritten
 * never leaves the entity holding two of a slot's values. A value is taken
 * only when another entity holds it: an entity is never refused the value
 * that it holds itself.
 *
 * Two entities can hold one value. The registry never issues a value twice,
 * but a value written onto an entity from outside it (a roster row's, a
 * prompt's, a caller's) is recorded as it is, and is taken for every other
 * entity.
 */
export class UniqueRegistry {
  /** For each slot, the value key that each entity holds. */
  private readonly held = new Map<string, Map<string, string>>();
  /** For each slot, how many entities hold each value key. */
  private readonly holders = new Map<string, Map<string, number>>();
  private readonly reserved = new Map<string, Map<string, number>>();
  private readonly sequences = new Map<string, number>();

  private slot(scope: string, variableId: string): string {
    return JSON.stringify([scope, variableId]);
  }

  /** Whether an entity other than `owner` holds `value` in the slot. */
  isTaken(
    scope: string,
    variableId: string,
    value: VariableValue,
    owner: string,
  ): boolean {
    const slot = this.slot(scope, variableId);
    const key = valueKey(value);
    const count = this.holders.get(slot)?.get(key) ?? 0;
    if (count === 0) return false;
    return count > 1 || this.held.get(slot)?.get(owner) !== key;
  }

  /**
   * How many values entities other than `owner` hold in a slot.
   *
   * Read by the draw as the allowance for walking past sequence positions a
   * value already occupies. Within one pass of the distinct-value sequence
   * each of those values can turn a position away at most once, so this
   * count is exactly the number of such refusals a draw can meet before the
   * sequence has offered everything it has. It is a size rather than a
   * traversal, so what a run draws never depends on the order values were
   * claimed in.
   */
  claimedCount(scope: string, variableId: string, owner: string): number {
    const slot = this.slot(scope, variableId);
    const counts = this.holders.get(slot);
    if (counts === undefined) return 0;
    const own = this.held.get(slot)?.get(owner);
    const onlyOwn = own !== undefined && counts.get(own) === 1;
    return counts.size - (onlyOwn ? 1 : 0);
  }

  /** Records that `owner` holds `value` in the slot, in place of its claim. */
  claim(
    scope: string,
    variableId: string,
    value: VariableValue,
    owner: string,
  ): void {
    this.release(scope, variableId, owner);
    this.hold(this.slot(scope, variableId), owner, valueKey(value));
  }

  private hold(slot: string, owner: string, key: string): void {
    const held = this.held.get(slot) ?? new Map<string, string>();
    held.set(owner, key);
    this.held.set(slot, held);
    const counts = this.holders.get(slot) ?? new Map<string, number>();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    this.holders.set(slot, counts);
  }

  /**
   * Notes what `owner` holds in the slots of `variableIds` and where their
   * sequences stand, and returns a function that puts them back: a draw that
   * is abandoned gives back the values that it claimed, and the entity holds
   * what it held before.
   */
  checkpoint(
    scope: string,
    variableIds: readonly string[],
    owner: string,
  ): () => void {
    const before = variableIds.map((variableId) => {
      const slot = this.slot(scope, variableId);
      return {
        variableId,
        key: this.held.get(slot)?.get(owner),
        sequence: this.sequences.get(slot),
      };
    });
    return () => {
      for (const { variableId, key, sequence } of before) {
        const slot = this.slot(scope, variableId);
        this.release(scope, variableId, owner);
        if (key !== undefined) this.hold(slot, owner, key);
        if (sequence === undefined) this.sequences.delete(slot);
        else this.sequences.set(slot, sequence);
      }
    };
  }

  /**
   * Gives back the value that `owner` holds in the slot, if any. An equal
   * value that another entity holds stays taken.
   */
  release(scope: string, variableId: string, owner: string): void {
    const slot = this.slot(scope, variableId);
    const held = this.held.get(slot);
    const key = held?.get(owner);
    if (held === undefined || key === undefined) return;
    held.delete(owner);
    const counts = this.holders.get(slot);
    const count = counts?.get(key) ?? 0;
    if (count > 1) counts?.set(key, count - 1);
    else counts?.delete(key);
  }

  /**
   * Holds a value back from generated draws without issuing it, for an entity
   * the run may still create. A roster row that can still be drawn reserves the
   * values it carries, so no node fabricated before it is issued one of them
   * and leaves the row's own node holding a duplicate. A value a prompt fixes
   * is held for the whole run, for the same reason.
   *
   * Softer than a claim: a draw left with nothing else takes a reserved value
   * anyway. A row that is never drawn holds nothing, and refusing a value on
   * account of an entity that may never exist is worse than the duplicate the
   * reservation guards against.
   *
   * Holds are counted rather than kept in a set, because two of them can want
   * the same value at once — a roster row carrying what a prompt elsewhere
   * fixes, or two rows carrying one value — and a set would let whichever hold
   * ended first give away a value the other still needed.
   */
  reserve(scope: string, variableId: string, value: VariableValue): void {
    const slot = this.slot(scope, variableId);
    const holds = this.reserved.get(slot) ?? new Map<string, number>();
    const key = valueKey(value);
    holds.set(key, (holds.get(key) ?? 0) + 1);
    this.reserved.set(slot, holds);
  }

  unreserve(scope: string, variableId: string, value: VariableValue): void {
    const holds = this.reserved.get(this.slot(scope, variableId));
    if (holds === undefined) return;

    const key = valueKey(value);
    const held = holds.get(key);
    if (held === undefined) return;
    if (held > 1) holds.set(key, held - 1);
    else holds.delete(key);
  }

  isReserved(scope: string, variableId: string, value: VariableValue): boolean {
    return (
      this.reserved.get(this.slot(scope, variableId))?.has(valueKey(value)) ??
      false
    );
  }

  nextSeq(scope: string, variableId: string): number {
    const slot = this.slot(scope, variableId);
    const next = this.sequences.get(slot) ?? 0;
    this.sequences.set(slot, next + 1);
    return next;
  }
}
