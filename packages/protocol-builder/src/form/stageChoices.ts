/**
 * Something the researcher chose in the stage editor that decides which
 * controls are on screen, and that the stage itself may not say: an optional
 * section switched on and still empty, for one.
 */
export type StageChoice = string | boolean | null;

export type StageChoices = ReadonlyMap<string, StageChoice>;

type Owner = Readonly<{
  /** Tells one mounted component from the next under the same key. */
  token: object;
  show: (choice: StageChoice) => void;
}>;

/**
 * The choices of the components on screen, kept for the undo history
 * (`StageHistory`): each component owns its choice while it is mounted, and
 * the history records it and puts it back.
 */
export class StageChoicesStore {
  #choices: StageChoices = new Map();
  /** Put back for components that are not on screen yet, until they are. */
  #awaited: StageChoices = new Map();
  readonly #owners = new Map<string, Owner>();
  readonly #listeners = new Set<() => void>();

  readonly read = (): StageChoices => this.#choices;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** What a component about to mount should start on, if Undo or Redo said. */
  awaited(key: string): StageChoice | undefined {
    return this.#awaited.get(key);
  }

  /** Takes up the choice of a component that has mounted, until it unmounts. */
  own(
    key: string,
    choice: StageChoice,
    show: (choice: StageChoice) => void,
  ): () => void {
    const token = {};
    this.#owners.set(key, { token, show });
    this.#awaited = without(this.#awaited, key);
    this.record(key, choice);
    return () => {
      if (this.#owners.get(key)?.token !== token) return;
      this.#owners.delete(key);
      this.#choices = without(this.#choices, key);
      this.#notify();
    };
  }

  record(key: string, choice: StageChoice): void {
    if (this.#choices.get(key) === choice) return;
    this.#choices = new Map(this.#choices).set(key, choice);
    this.#notify();
  }

  /** Puts back what `choices` says, and leaves any other choice as it is. */
  restore(choices: StageChoices): void {
    const next = new Map(this.#choices);
    const awaited = new Map<string, StageChoice>();
    for (const [key, choice] of choices) {
      const owner = this.#owners.get(key);
      if (owner === undefined) {
        awaited.set(key, choice);
        continue;
      }
      if (next.get(key) === choice) continue;
      next.set(key, choice);
      owner.show(choice);
    }
    this.#choices = next;
    this.#awaited = awaited;
    this.#notify();
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}

const without = (choices: StageChoices, key: string): StageChoices => {
  if (!choices.has(key)) return choices;
  const next = new Map(choices);
  next.delete(key);
  return next;
};
