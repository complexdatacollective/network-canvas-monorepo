import { SyntheticInterview } from '@codaco/protocol-utilities';
import type { Conditions, Functions, Label } from '@codaco/protocol-validation';

/** A node type's own Label, and the definitions that its text reads. */
type CustomNodeLabel = Readonly<{
  label: Label;
  conditions?: Conditions;
  functions?: Functions;
}>;

/**
 * A synthetic interview with the definitions that `SyntheticInterview` does
 * not write: a node type's own Label, and the uses of functions that a
 * stage's text shows.
 *
 * `SyntheticInterview` gives every node type the default Label and writes no
 * stage `functions`. A scenario about a researcher's Label, or about a
 * function in a stage's text, sets them here, as Architect stores them: a
 * Label as the text on `codebook.node[type].label` with the conditions and
 * functions that it reads on the type, and a stage's functions on the
 * stage's `functions`.
 */
export class SyntheticInterviewWithDefinitions extends SyntheticInterview {
  readonly #labels = new Map<string, CustomNodeLabel>();
  readonly #stageFunctions = new Map<string, Functions>();

  setNodeLabel(nodeTypeId: string, label: CustomNodeLabel): void {
    this.#labels.set(nodeTypeId, label);
  }

  setStageFunctions(stageId: string, functions: Functions): void {
    this.#stageFunctions.set(stageId, functions);
  }

  override getProtocol(): ReturnType<SyntheticInterview['getProtocol']> {
    const protocol = super.getProtocol();
    const node = protocol.codebook.node;
    return {
      ...protocol,
      codebook:
        node === undefined
          ? protocol.codebook
          : {
              ...protocol.codebook,
              node: Object.fromEntries(
                Object.entries(node).map(([id, definition]) => {
                  // `SyntheticInterview` types its codebook entries as
                  // unknown; each one it writes is an object.
                  const own = this.#labels.get(id);
                  return [
                    id,
                    own === undefined ||
                    typeof definition !== 'object' ||
                    definition === null
                      ? definition
                      : { ...definition, ...own },
                  ];
                }),
              ),
            },
      stages: protocol.stages.map((stage) => {
        const functions = this.#stageFunctions.get(stage.id);
        return functions === undefined ? stage : { ...stage, functions };
      }),
    };
  }
}
