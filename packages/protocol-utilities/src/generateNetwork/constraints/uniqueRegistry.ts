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

/** What one entity holds in a slot: an answer's value, or a reservation. */
type Holding = Readonly<{ key: string; answer: boolean }>;

/**
 * The values that each `unique` slot has issued, and which entity holds each.
 *
 * A slot holds at most one value for each entity (a node, edge or ego id).
 * The value is either an answer or a reservation. An answer is a value that
 * the entity holds in the slot's variable (`claim`), and is taken for every
 * other entity. A reservation is a value that a draw chose for an answer that
 * a later stage may ask, while the entity has no answer to the variable
 * (`reserveFor`). That answer may never be given, so the value is only held
 * back from other entities' answers, as a value is for a roster row
 * (`reserve`), and is never taken from them. It is taken for the values that
 * draws choose for other entities' answers still to come (`isHeld`).
 * Claiming or reserving a value for an entity replaces whatever the entity
 * held in the slot, so an answer that is drawn again, cleared or overwritten
 * never leaves the entity holding two of a slot's values. An entity is never
 * refused, or held back from, the value that it holds itself.
 *
 * Two entities can hold one value. The registry never issues a value twice,
 * but a value written onto an entity from outside it (a roster row's, a
 * prompt's, a caller's) is recorded as it is (`claimFixedValues`).
 */
export class UniqueRegistry {
  /** For each slot, what each entity holds. */
  private readonly held = new Map<string, Map<string, Holding>>();
  /** For each slot, how many entities hold each value key as an answer. */
  private readonly holders = new Map<string, Map<string, number>>();
  /** For each slot, how many entities hold back each value key (`reserveFor`). */
  private readonly reservers = new Map<string, Map<string, number>>();
  /** For each slot, how many holds of no entity hold back each value key (`reserve`). */
  private readonly reserved = new Map<string, Map<string, number>>();
  private readonly sequences = new Map<string, number>();

  private slot(scope: string, variableId: string): string {
    return JSON.stringify([scope, variableId]);
  }

  private holdingOf(slot: string, owner: string): Holding | undefined {
    return this.held.get(slot)?.get(owner);
  }

  /** Whether an entity other than `owner` holds `value` in the slot as an answer. */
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
    const own = this.holdingOf(slot, owner);
    return count > 1 || own?.answer !== true || own.key !== key;
  }

  /**
   * How many values entities other than `owner` hold in a slot as answers.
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
    const own = this.holdingOf(slot, owner);
    const onlyOwn = own?.answer === true && counts.get(own.key) === 1;
    return counts.size - (onlyOwn ? 1 : 0);
  }

  /**
   * How many values entities other than `owner` hold in a slot, as answers
   * or as reservations for later answers (`isHeld`). The allowance of
   * `claimedCount`, for a draw that `isHeld` turns away.
   */
  heldCount(scope: string, variableId: string, owner: string): number {
    const slot = this.slot(scope, variableId);
    const answers = this.holders.get(slot);
    const reservations = this.reservers.get(slot);
    const keys = new Set([
      ...(answers?.keys() ?? []),
      ...(reservations?.keys() ?? []),
    ]);
    const own = this.holdingOf(slot, owner);
    const onlyOwn =
      own !== undefined &&
      (answers?.get(own.key) ?? 0) + (reservations?.get(own.key) ?? 0) === 1;
    return keys.size - (onlyOwn ? 1 : 0);
  }

  /**
   * Records that `owner` holds `value` in the slot as an answer, in place of
   * what it held there.
   */
  claim(
    scope: string,
    variableId: string,
    value: VariableValue,
    owner: string,
  ): void {
    this.release(scope, variableId, owner);
    this.hold(this.slot(scope, variableId), owner, {
      key: valueKey(value),
      answer: true,
    });
  }

  /**
   * Holds `value` back for an answer that a later stage may ask of `owner`,
   * in place of what `owner` held in the slot. Draws for other entities
   * prefer other values, as they do for a value held back for a roster row
   * (`reserve`), and take it where nothing else is left. When the later stage
   * asks the answer, its draw claims the value that it takes (`claim`).
   */
  reserveFor(
    scope: string,
    variableId: string,
    value: VariableValue,
    owner: string,
  ): void {
    this.release(scope, variableId, owner);
    this.hold(this.slot(scope, variableId), owner, {
      key: valueKey(value),
      answer: false,
    });
  }

  private hold(slot: string, owner: string, holding: Holding): void {
    const held = this.held.get(slot) ?? new Map<string, Holding>();
    held.set(owner, holding);
    this.held.set(slot, held);
    adjustCount(
      holding.answer ? this.holders : this.reservers,
      slot,
      holding.key,
      1,
    );
  }

  /**
   * Notes what `owner` holds in the slots of `variableIds` and where their
   * sequences stand, and returns a function that puts them back: a draw that
   * is abandoned gives back the values that it claimed or reserved, and the
   * entity holds what it held before.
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
        holding: this.holdingOf(slot, owner),
        sequence: this.sequences.get(slot),
      };
    });
    return () => {
      for (const { variableId, holding, sequence } of before) {
        const slot = this.slot(scope, variableId);
        this.release(scope, variableId, owner);
        if (holding !== undefined) this.hold(slot, owner, holding);
        if (sequence === undefined) this.sequences.delete(slot);
        else this.sequences.set(slot, sequence);
      }
    };
  }

  /**
   * Gives back the value that `owner` holds in the slot, if any, whether an
   * answer or a reservation. An equal value that another entity holds stays
   * taken or held back.
   */
  release(scope: string, variableId: string, owner: string): void {
    const slot = this.slot(scope, variableId);
    const held = this.held.get(slot);
    const holding = held?.get(owner);
    if (held === undefined || holding === undefined) return;
    held.delete(owner);
    adjustCount(
      holding.answer ? this.holders : this.reservers,
      slot,
      holding.key,
      -1,
    );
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
    adjustCount(
      this.reserved,
      this.slot(scope, variableId),
      valueKey(value),
      1,
    );
  }

  unreserve(scope: string, variableId: string, value: VariableValue): void {
    adjustCount(
      this.reserved,
      this.slot(scope, variableId),
      valueKey(value),
      -1,
    );
  }

  /**
   * Whether a reservation other than `owner`'s holds `value` back in the
   * slot (`reserve`, `reserveFor`).
   */
  isReserved(
    scope: string,
    variableId: string,
    value: VariableValue,
    owner: string,
  ): boolean {
    const slot = this.slot(scope, variableId);
    const key = valueKey(value);
    return (
      (this.reserved.get(slot)?.get(key) ?? 0) > 0 ||
      this.reservedByOthers(slot, key, owner)
    );
  }

  /**
   * Whether an entity other than `owner` holds `value` in the slot, as an
   * answer (`claim`) or as a reservation for a later answer (`reserveFor`).
   * A value drawn for an answer that a later stage may ask takes no value
   * that is held, so the reservations of entities for one variable stay
   * apart, and a roster prefers rows whose values are not held.
   */
  isHeld(
    scope: string,
    variableId: string,
    value: VariableValue,
    owner: string,
  ): boolean {
    return (
      this.isTaken(scope, variableId, value, owner) ||
      this.reservedByOthers(
        this.slot(scope, variableId),
        valueKey(value),
        owner,
      )
    );
  }

  /** Whether an entity other than `owner` reserves `key` in the slot. */
  private reservedByOthers(slot: string, key: string, owner: string): boolean {
    const holds = this.reservers.get(slot)?.get(key) ?? 0;
    const own = this.holdingOf(slot, owner);
    return holds > (own?.answer === false && own.key === key ? 1 : 0);
  }

  nextSeq(scope: string, variableId: string): number {
    const slot = this.slot(scope, variableId);
    const next = this.sequences.get(slot) ?? 0;
    this.sequences.set(slot, next + 1);
    return next;
  }
}

/**
 * Adds `delta` to the count of `key` in `slot`, and forgets a key whose count
 * reaches zero. A count never goes below zero.
 */
function adjustCount(
  counts: Map<string, Map<string, number>>,
  slot: string,
  key: string,
  delta: number,
): void {
  const keys = counts.get(slot) ?? new Map<string, number>();
  const next = (keys.get(key) ?? 0) + delta;
  if (next > 0) keys.set(key, next);
  else keys.delete(key);
  counts.set(slot, keys);
}
