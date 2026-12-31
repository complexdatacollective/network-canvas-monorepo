import { createContext, useContext } from 'react';

import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type Codebook,
  contextualRuleRefusal,
  dynamicValueNameFor,
  functionRolesRead,
  type Functions,
  networkReadThrough,
  RULE_SITES,
  ruleSiteAllowsFunction,
  parseDynamicValueName,
  type Stage,
  type TextReadPlace,
  encryptedAnswerReadBy,
  textReads,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import type { FunctionRuleSource } from '../fields/dynamicText/editorEnvironment.ts';
import {
  codebookVariable,
  storedDynamicAttribute,
} from '../fields/dynamicText/valueNaming.ts';
import { useHasProtocolBuilderHost } from '../state/context.ts';
import {
  useProtocolContext,
  useProtocolReading,
} from '../state/protocolContext.ts';
import type { DataFileRowAttributes } from './dataFileRuleAttributes.ts';
import type {
  FunctionRuleReading,
  MissingReference,
} from './ruleDescription.ts';

type GivenRuleCodebook = Readonly<{
  /** What the rules may be about, which they are built and judged against. */
  codebook: Readonly<Codebook>;
  /** The whole codebook, whose types are listed. */
  wholeCodebook: Readonly<Codebook>;
}>;

const RuleCodebookContext = createContext<GivenRuleCodebook | undefined>(
  undefined,
);

/**
 * Gives the rule editors beneath it the codebook to build rules against, in
 * place of the open protocol's own. For a rule set outside a stage editor,
 * where there is no protocol read model to ask, and for one whose rules are
 * about fewer types than the protocol has: a node type's label condition is
 * asked of that one node type, so its editor is given a codebook holding
 * only that type among the nodes, and lists the types of the whole one.
 */
export const RuleCodebookProvider = RuleCodebookContext.Provider;

type RuleProtocol = GivenRuleCodebook &
  Readonly<{
    /** Absent outside a stage editor and a codebook page. */
    stages?: readonly Readonly<Stage>[];
    /** Whether the protocol is still being read, and may gain a type. */
    stillReading: boolean;
  }>;

/**
 * What a rule editor builds its rules against: the codebook that a
 * `RuleCodebookProvider` above it gives, or else the open protocol's, with the
 * stages of the open protocol, which say which node types have each layout.
 */
export function useRuleProtocol(): RuleProtocol {
  const given = useContext(RuleCodebookContext);
  const hasHost = useHasProtocolBuilderHost();
  // The protocol's read model throws outside a `ProtocolBuilder`, and is not
  // needed there where a codebook is given. Whether there is one is decided by
  // where a rule editor is mounted, and stays so.
  if (!hasHost && given !== undefined) return { ...given, stillReading: false };
  // oxlint-disable react-hooks/rules-of-hooks, react/hooks -- see above: the branch never changes between renders of one mounted editor
  const { codebook, orderedStages } = useProtocolContext();
  const stillReading = useProtocolReading().status === 'reading';
  // oxlint-enable react-hooks/rules-of-hooks, react/hooks
  return {
    codebook,
    wholeCodebook: codebook,
    ...given,
    stages: orderedStages,
    stillReading,
  };
}

/** The codebook that rules are built against (`useRuleProtocol`). */
export function useRuleCodebook(): Readonly<Codebook> {
  return useRuleProtocol().codebook;
}

const DataFileRowAttributesContext = createContext<
  DataFileRowAttributes | undefined
>(undefined);

/**
 * Tells the rule editors beneath it that their rules read the rows of a data
 * file, and which attributes those rows carry: the filter of a side panel
 * that lists a data file. The attribute lists show the others as not
 * available, giving the reason, and a rule about one is refused by the
 * rule set's validation (`unmappedRuleProblem`).
 */
export const DataFileRowAttributesProvider =
  DataFileRowAttributesContext.Provider;

export function useDataFileRowAttributes(): DataFileRowAttributes | undefined {
  return useContext(DataFileRowAttributesContext);
}

const FunctionRulesContext = createContext<FunctionRuleSource | undefined>(
  undefined,
);

/**
 * Lets the rule editors beneath build rules that compare the result of a
 * function, with the owner's uses of functions and how to add one: the owner (a
 * stage, or an owner in the codebook) declares the functions that its rules
 * compare.
 */
export const FunctionRulesProvider = FunctionRulesContext.Provider;

export function useFunctionRules(): FunctionRuleSource | undefined {
  return useContext(FunctionRulesContext);
}

/**
 * What the use `id` of `functions`, or a use that its parameters read, names and
 * `codebook` no longer has: a node type or an edge type that is counted, or an
 * attribute or a dynamic attribute that is read. Undefined where it has them
 * all. The protocol's validation refuses such a function
 * (`function-validation.ts`), without naming the rule that uses it.
 */
export const missingReferenceOf = (
  id: string,
  functions: Functions,
  codebook: Readonly<Codebook>,
): MissingReference | undefined => {
  // Without the codebook, the walk stops at the names that the functions
  // write. What a dynamic attribute reads is a problem of its own definition.
  const reads = textReads(
    [
      {
        name: dynamicValueNameFor({ kind: 'function', id }),
        place: { kind: 'stage', functions },
      },
    ],
    undefined,
  );
  const { countedTypes, countedEdgeTypes } = networkReadThrough(reads);
  const nodeType = countedTypes.find(
    (type) => readOwnProperty(codebook.node, type) === undefined,
  );
  if (nodeType !== undefined) return { kind: 'nodeType', id: nodeType };
  const edgeType = countedEdgeTypes.find(
    (type) =>
      type !== undefined && readOwnProperty(codebook.edge, type) === undefined,
  );
  if (edgeType !== undefined) return { kind: 'edgeType', id: edgeType };
  for (const { parsed } of reads) {
    if (
      parsed.kind === 'attribute' &&
      codebookVariable(codebook, parsed.variableId) === undefined
    ) {
      return { kind: 'attribute', id: parsed.variableId };
    }
    if (
      (parsed.kind === 'dynamicAttribute' ||
        parsed.kind === 'interviewDynamicAttribute') &&
      storedDynamicAttribute(codebook, parsed.id) === undefined
    ) {
      return { kind: 'attribute', id: parsed.id };
    }
  }
  return undefined;
};

/**
 * How the rule descriptions read the uses of functions of `source`. With the
 * codebook, it knows which uses name something that the codebook no longer has
 * (`missingReferenceOf`). With the entities in context too, it knows which uses
 * read an encrypted attribute, directly or through a dynamic attribute
 * (`encryptedAnswerReadBy`), whose result a rule can only check for an answer.
 * An entity whose type is not known, such as an end of an edge, can be of any
 * type. With the site of the rules, it also knows which uses a rule there
 * cannot compare. With the site, or else with the values that are in context, it
 * knows which contextual attributes a rule can compare.
 */
export const functionRuleReadingOf = (
  source: Pick<FunctionRuleSource, 'functions' | 'naming' | 'site'> &
    Partial<
      Pick<
        FunctionRuleSource,
        'codebook' | 'entities' | 'choices' | 'languages'
      >
    >,
): FunctionRuleReading => {
  const { codebook, choices, languages } = source;
  const contextualChoice = (name: string) =>
    choices?.find(
      (choice) => choice.kind === 'contextualAttribute' && choice.name === name,
    );
  const functionUseOf = (id: string) => readOwnProperty(source.functions, id);
  const place: TextReadPlace = {
    kind: 'stage',
    functions: source.functions,
    typesOf: (role) => {
      const type = source.entities?.find((each) => each.role === role)?.type;
      return type === undefined ? undefined : [type];
    },
  };
  return {
    readsEncrypted: (id) =>
      encryptedAnswerReadBy(
        dynamicValueNameFor({ kind: 'function', id }),
        place,
        codebook,
      ) !== undefined,
    label: (id) =>
      functionUseOf(id) === undefined
        ? undefined
        : presentationalTextValue(
            source.naming.recordedLabel(
              dynamicValueNameFor({ kind: 'function', id }),
            ),
          ),
    parts: (id) => source.naming.functionParts(id),
    kind: (id) => functionUseOf(id)?.function,
    refusedBy: (id) => {
      const { site } = source;
      if (site === undefined) return undefined;
      const limit = RULE_SITES[site].function;
      return limit === 'none' ||
        ruleSiteAllowsFunction(site, functionRolesRead(id, source.functions))
        ? undefined
        : limit;
    },
    missing: (id) =>
      codebook === undefined
        ? undefined
        : missingReferenceOf(id, source.functions, codebook),
    contextualRefusal: (name) => {
      const parsed = parseDynamicValueName(name);
      if (parsed?.kind !== 'contextualAttribute') return undefined;
      if (source.site !== undefined) {
        // A rule outside a condition is about the node that is filtered.
        return 'role' in parsed && parsed.role !== 'node'
          ? 'notInContext'
          : contextualRuleRefusal(source.site, parsed.attribute);
      }
      if (choices === undefined) return undefined;
      const choice = contextualChoice(name);
      return choice === undefined ? 'notInContext' : choice.refusal;
    },
    nodeTypesOf: (name) => {
      const types = contextualChoice(name)?.options ?? [];
      return types.length === 0
        ? undefined
        : types.map(({ value }) => String(value));
    },
    ...(languages !== undefined && { languages }),
  };
};
