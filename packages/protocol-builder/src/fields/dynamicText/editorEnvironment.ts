import { createContext, useContext } from 'react';

import type { RichTextOutsideValue } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import type {
  Codebook,
  DynamicValueRole,
  DynamicValueWithholding,
  Functions,
  LocaleTag,
  RuleSite,
} from '@codaco/protocol-validation';

import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import type { ConditionScope } from '../../rules/conditionScope.ts';
import type { ConditionReading } from '../../rules/shortRuleSentence.ts';
import type { NewConditionalSections } from './newConditionalSections.ts';
import type { ValueNaming } from './valueNaming.ts';

/**
 * The conditions that the text's logic tests, kept on the stage beside the
 * text, and what their rules may be about.
 */
type EditorConditions = Readonly<{
  values: Readonly<Record<string, unknown>>;
  /** Writes them; absent where they are only read. */
  set?: (next: Readonly<Record<string, unknown>>) => void;
  scope: ConditionScope;
  /** Whether rules can be written here at all. */
  writes: boolean;
}>;

/**
 * Who a text belongs to, which decides where the conditions and the uses of
 * functions that it declares are kept: a stage's (`stage.conditions`,
 * `stage.functions`), or a codebook owner's, for a node type's Label and the
 * dynamic attributes of a node type, an edge type, the participant or the
 * interview. What a codebook owner declares reads only its own entity and the
 * interview.
 */
export type TextOwner =
  | Readonly<{ kind: 'stage' }>
  | Readonly<{
      kind: 'codebook';
      entity: 'node' | 'edge' | 'ego' | 'interview';
      /** The node or edge type; absent for the participant and the interview. */
      type?: string;
    }>;

/** The conditions and the uses of functions that an owner declares, by id. */
export type TextDefinitions = Readonly<{
  conditions: Readonly<Record<string, unknown>>;
  functions: Readonly<Record<string, unknown>>;
}>;

/**
 * The owner of the texts beneath it, given by whatever edits the owner: the
 * stage editor (`StageEditorShell`), and the editors of the codebook's
 * definitions. Each text editor reads it through `EditorOwnerContext`.
 */
export type EditorOwner = Readonly<{
  owner: TextOwner;
  definitions: TextDefinitions;
  /**
   * Writes the owner's definitions, given what they are now. Absent where
   * they are only read: the texts beneath it can then change only the
   * wording of their logic, never its rules or cases
   * (`DynamicTextEnvironment.changesLogic`). A condition or a function that
   * no text uses any more stays until the owner is saved
   * (`withoutUnusedTextDefinitions`).
   */
  writeDefinitions?: (
    update: (current: TextDefinitions) => TextDefinitions,
  ) => void;
  /**
   * What a write of the definitions changes, as the undo history of the
   * editor that made it reads and writes it: each write that an editor
   * beneath makes is then one step of that editor's history, which its Undo
   * takes back with the text as it was (`useDefinitionsHistory`). Absent
   * where a write is no step of any history.
   */
  history?: RichTextOutsideValue;
}>;

export const EditorOwnerContext = createContext<EditorOwner | null>(null);

/**
 * An entity in context where the text is shown: how the text names it, what
 * it is, and its type in the codebook (absent for the participant, and for
 * the ends of an edge, which can be nodes of any type).
 */
export type EditorEntity = Readonly<{
  role: DynamicValueRole;
  entity: 'node' | 'edge' | 'ego';
  type?: string;
  /** Whether it is the node that the stage is placing while the text shows. */
  placed?: true;
}>;

/**
 * An entity that the stage offers in another setting but not here, with the
 * reason (`dynamicValueWithheldRolesAt`): the Insert attribute menu lists it,
 * disabled, so the researcher learns which setting offers it.
 */
export type WithheldEntity = EditorEntity &
  Readonly<{ withheld: DynamicValueWithholding }>;

/**
 * What the parameters of a function can choose from: the values that its
 * parameters can read, the entities in context, and the codebook's node
 * types.
 */
export type FunctionParameterSource = Readonly<{
  naming: ValueNaming;
  /** What text here can show, of which a parameter reads values of its type. */
  choices: readonly DynamicValueChoice[];
  entities: readonly EditorEntity[];
  codebook: Readonly<Codebook> | undefined;
}>;

/**
 * What rules need to compare a function's result, or to sort by it: the uses of functions of
 * their owner (a stage, or an entity type of the codebook), and how to add some
 * (absent where they cannot be written).
 */
export type FunctionRuleSource = FunctionParameterSource &
  Readonly<{
    functions: Functions;
    /**
     * Where the rules are, for the rules of a stage outside its conditions,
     * which limits what the functions that they compare can read
     * (`RULE_SITES`). Absent for the rules of a condition.
     */
    site?: RuleSite;
    /**
     * Writes `uses` by id: the use that a rule compares, and the uses nested
     * in its parameters, whether new (`createFunctionId`) or the owner's own
     * with other parameters. The rule editor calls it only when the rule that
     * compares the use is saved.
     */
    add?: (uses: Functions) => void;
    /**
     * For the rules of a dynamic attribute: whether the value of that name
     * reads the attribute that is being edited. Neither a rule nor a parameter
     * of a function that a rule compares can read such a value.
     */
    refuses?: (name: string) => boolean;
    /**
     * The languages of the protocol, which a rule about the interview language
     * compares it with. Absent until they are read.
     */
    languages?: readonly LocaleTag[];
  }>;

/**
 * What the views inside a text's editor (conditional sections and their cases)
 * know about where the text is, read through a context: a node view is
 * given only its own node.
 */
export type DynamicTextEnvironment = Readonly<{
  /** The language being edited. */
  locale: LocaleTag;
  /** The protocol's default language. */
  defaultLocale: LocaleTag;
  naming: ValueNaming;
  /** What text here can show and choose by. */
  choices: readonly DynamicValueChoice[];
  conditions: EditorConditions;
  /** Who the text belongs to. */
  owner: TextOwner;
  /** The conditions and the uses of functions that the owner declares. */
  definitions: TextDefinitions;
  /** Writes them; absent where they cannot be written (see `EditorOwner`). */
  writeDefinitions?: EditorOwner['writeDefinitions'];
  /** The entities in context, in the order in which the text names them. */
  entities: readonly EditorEntity[];
  /** The entities that the stage offers in another setting, with why. */
  withheldEntities?: readonly WithheldEntity[];
  codebook: Readonly<Codebook> | undefined;
  /** Whether the text is a form's, whose conditional sections can contain fields. */
  isForm: boolean;
  /**
   * For the text of a form: the attribute that the field `fieldId` collects,
   * or nothing for a field that has none yet. What a conditional section's rules read
   * as answers on the form.
   */
  formFieldVariable?: (fieldId: string) => string | undefined;
  /** Whether the text can be changed. */
  editable: boolean;
  /**
   * Whether its logic can be changed too, and new logic put in: the kind of
   * each logic, its rules and its cases. Not where the owner's definitions
   * are only read (an `EditorOwner` without `writeDefinitions`): there only
   * the wording of each case can be changed.
   */
  changesLogic: boolean;
  /** A translatable string in the language being edited, with its fallback. */
  labelText: (label: unknown) => string;
  /**
   * The rules of the condition `conditionId` (of those beside the text), and
   * what they are read with, to be drawn or written in a few words.
   */
  conditionReading: (conditionId: string) => ConditionReading;
  /** The conditional sections just put in from the toolbar, until left. */
  newSections: NewConditionalSections;
  /**
   * The cases that the conditional section whose settings are shown had as
   * they opened (none, for a section just put in). What is wrong with the
   * rules of a case added since is drawn as a problem only once they have
   * been changed.
   */
  casesAtOpening: ReadonlySet<string>;
  setCasesAtOpening: (keys: ReadonlySet<string>) => void;
}>;

/** What the parameters of a function in a text can choose from. */
export const parameterSourceOf = ({
  naming,
  choices,
  entities,
  codebook,
}: DynamicTextEnvironment): FunctionParameterSource => ({
  naming,
  choices,
  entities,
  codebook,
});

export const DynamicTextEnvironmentContext =
  createContext<DynamicTextEnvironment | null>(null);

export function useDynamicTextEnvironment(): DynamicTextEnvironment {
  const environment = useContext(DynamicTextEnvironmentContext);
  if (environment === null) {
    throw new Error(
      'A view of a dynamic text editor was drawn outside its editor.',
    );
  }
  return environment;
}
