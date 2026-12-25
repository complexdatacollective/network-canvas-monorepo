import { createContext, useContext } from 'react';

import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type Codebook,
  dynamicValueNameFor,
  functionRolesRead,
  type Functions,
  networkReadThrough,
  RULE_SITES,
  ruleSiteAllowsFunction,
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
import { useProtocolContext } from '../state/protocolContext.ts';
import type { DataFileRowAttributes } from './dataFileRuleAttributes.ts';
import type {
  FunctionRuleReading,
  MissingReference,
} from './ruleDescription.ts';

const RuleCodebookContext = createContext<Readonly<Codebook> | undefined>(
  undefined,
);

/**
 * Gives the rule editors beneath it the codebook to build rules against, in
 * place of the open protocol's own. For a rule set outside a stage editor,
 * where there is no protocol read model to ask, and for one whose rules are
 * about fewer types than the protocol has: a node type's label condition is
 * asked of that one node type, so its editor is given a codebook holding
 * only that type among the nodes.
 */
export const RuleCodebookProvider = RuleCodebookContext.Provider;

type RuleProtocol = Readonly<{
  codebook: Readonly<Codebook>;
  /** Absent for a codebook given outside a stage editor. */
  stages?: readonly Readonly<Stage>[];
}>;

function useRuleProtocol(): RuleProtocol {
  const given = useContext(RuleCodebookContext);
  // Which of the two a rule editor reads is decided by where it is mounted,
  // and stays so for as long as it is: a provider is above it or it is not.
  // The protocol's read model throws outside a `ProtocolBuilder`, so it is
  // asked only where there is no codebook given.
  if (given !== undefined) return { codebook: given };
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- see above: the branch never changes between renders of one mounted editor
  const { codebook, orderedStages } = useProtocolContext();
  return { codebook, stages: orderedStages };
}

/**
 * The codebook a rule editor builds its rules against: the one a
 * `RuleCodebookProvider` above it gives, or else the open protocol's.
 */
export function useRuleCodebook(): Readonly<Codebook> {
  return useRuleProtocol().codebook;
}

/**
 * The stages of the open protocol, which say which node types have each
 * layout, or `undefined` beneath a `RuleCodebookProvider`.
 */
export function useRuleStages(): readonly Readonly<Stage>[] | undefined {
  return useRuleProtocol().stages;
}

/**
 * Whether the rule editors beneath build against a codebook given to them
 * rather than the open protocol's, and so choose a rule's type from that
 * codebook alone.
 */
export function useHasGivenRuleCodebook(): boolean {
  return useContext(RuleCodebookContext) !== undefined;
}

const DataFileRowAttributesContext = createContext<
  DataFileRowAttributes | undefined
>(undefined);

/**
 * Tells the rule editors beneath it that their rules read the rows of a data
 * file, and which attributes those rows carry: the filter of a side panel
 * that lists a data file. The attribute lists show the others as not
 * available, giving the reason, and a rule about one is reported on its row
 * and refused by the rule set's validation (`unmappedRuleProblem`).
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
 * cannot compare.
 */
export const functionRuleReadingOf = (
  source: Pick<FunctionRuleSource, 'functions' | 'naming' | 'site'> &
    Partial<Pick<FunctionRuleSource, 'codebook' | 'entities'>>,
): FunctionRuleReading => {
  const { codebook } = source;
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
  };
};
