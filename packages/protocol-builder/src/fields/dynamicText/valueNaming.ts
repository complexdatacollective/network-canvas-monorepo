import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import {
  type InterfaceLanguage,
  interfaceLanguage,
} from '@codaco/fresco-ui/interfaceLanguage';
import { optionLabelText } from '@codaco/fresco-ui/OptionLabel';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';
import {
  type Codebook,
  type ContextualBindingEntry,
  CONTEXTUAL_ATTRIBUTES,
  CONTEXTUAL_VALUES,
  definitionOwnersOf,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  FALSE_CASE,
  type FunctionUse,
  type InterviewContextualAttribute,
  type NodeContextualAttribute,
  optionIdFromCaseKey,
  ownerDefinitionOf,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import { booleanValueText } from '../../codebook/booleanValue.ts';
import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import { codebookLabel } from '../../rules/ruleCodebook.ts';
import {
  variablePillKindOf,
  type VariablePillProps,
} from '../VariablePill.tsx';
import {
  contextualCaseLabel,
  contextualValueName,
} from './contextualValueNames.ts';
import {
  type FunctionUsePart,
  functionUseParts,
  functionUseText,
  type FunctionValueNames,
  partsOfEntity,
} from './functionCatalog.ts';
import { draftOfUse } from './functionDraft.ts';

export const valueNamingMessages = defineMessages({
  protocolName: {
    id: 'protocolBuilder.dynamicText.protocolName',
    defaultMessage: 'Protocol name',
    description:
      'Name of an interview attribute that a researcher can insert into text that a participant reads: the name of the protocol (the study’s interview) that the participant is taking.',
  },
  interviewLanguage: {
    id: 'protocolBuilder.dynamicText.interviewLanguage',
    defaultMessage: 'Interview language',
    description:
      'Name of an interview attribute that a researcher can insert into text that a participant reads: the name of the language that the interview is shown in.',
  },
  interviewId: {
    id: 'protocolBuilder.dynamicText.interviewId',
    defaultMessage: 'Interview ID',
    description:
      'Name of an interview attribute that a researcher can insert into text that a participant reads: the ID that identifies the interview.',
  },
  today: {
    id: 'protocolBuilder.dynamicText.today',
    defaultMessage: 'Today’s date',
    description:
      'Name of a value that Network Canvas supplies in text that a participant reads: the date on which the interview takes place.',
  },
  nodeType: {
    id: 'protocolBuilder.dynamicText.nodeType',
    defaultMessage: 'Node type',
    description:
      'Name of a value that Network Canvas supplies in text that a participant reads: the node type of the node that the text refers to, such as Person. Shown on its own for one node, and as “First node: Node type” or “Second node: Node type” for one of two nodes. A node is one entity in the network, which may not be a person.',
  },
  nodeNumber: {
    id: 'protocolBuilder.dynamicText.nodeNumber',
    defaultMessage: 'Node number',
    description:
      'Name of a value that Network Canvas supplies in text that a participant reads: the position of the node that the text refers to among the nodes of its node type, in the order in which they were added (1, 2, 3). Shown on its own for one node, and as “First node: Node number” or “Second node: Node number” for one of two nodes. A node is one entity in the network, which may not be a person.',
  },
  deletedFunction: {
    id: 'protocolBuilder.dynamicText.deletedFunction',
    defaultMessage: 'Deleted function',
    description:
      'Shown in place of a function in a piece of text that a participant reads, when the parameters of the function are no longer in the protocol. A function is a calculation that Network Canvas provides, such as Initials or Node number. Also shown in the “Sort by” control of a sort rule, in place of a function that the stage no longer has.',
  },
  firstNodeValue: {
    id: 'protocolBuilder.dynamicText.dyadSourceValue',
    defaultMessage: 'First node: {attribute}',
    description:
      'Name of an inserted value, as it appears in the text and in the Attribute list (the list that Attribute in a text editor’s Insert menu opens): an attribute, the label or a dynamic attribute of the first of two nodes that the text refers to, either the first node of a pair that a question asks about together or the first of the two nodes that an edge connects. attribute is its name, such as “nickname” as the researcher wrote it, or “label”. A node is one entity in the network, which may not be a person; an edge is a connection between two nodes.',
  },
  secondNodeValue: {
    id: 'protocolBuilder.dynamicText.dyadTargetValue',
    defaultMessage: 'Second node: {attribute}',
    description:
      'Name of an inserted value, as it appears in the text and in the Attribute list (the list that Attribute in a text editor’s Insert menu opens): an attribute, the label or a dynamic attribute of the second of two nodes that the text refers to, either the second node of a pair that a question asks about together or the second of the two nodes that an edge connects. attribute is its name, such as “nickname” as the researcher wrote it, or “label”. A node is one entity in the network, which may not be a person; an edge is a connection between two nodes.',
  },
  label: {
    id: 'protocolBuilder.dynamicText.label',
    defaultMessage: 'label',
    description:
      'Name of an inserted value, as it appears in the text and in the Attribute list (the list that Attribute in a text editor’s Insert menu opens): the label of a node, which is shown on the node during the interview. Every node type has a label, which the researcher can change. Shown on its own for the node that the text refers to, and as “First node: label” or “Second node: label” for one of two nodes. Written in lowercase, like the names that researchers give to attributes. A node is one entity in the network, which may not be a person.',
  },
  deletedAttribute: {
    id: 'protocolBuilder.dynamicText.deletedAttribute',
    defaultMessage: 'Deleted attribute',
    description:
      'Shown in place of a value in a piece of text that a participant reads, when the attribute that the value comes from has been deleted from the codebook. The researcher should remove the value or insert another one.',
  },
  deletedDynamicAttribute: {
    id: 'protocolBuilder.dynamicText.deletedDynamicAttribute',
    defaultMessage: 'Deleted dynamic attribute',
    description:
      'Shown in place of a dynamic attribute in a piece of text that a participant reads, when the dynamic attribute has been deleted from the codebook. A dynamic attribute is a value, such as a nickname or an age, that is worked out during the interview from other values.',
  },
  deletedOption: {
    id: 'protocolBuilder.dynamicText.deletedOption',
    defaultMessage: 'Deleted option',
    description:
      'Label of a case of conditional text or of a conditional section that was written for one answer to an attribute, when that answer (one of the attribute’s options) has been deleted from the codebook.',
  },
  deletedCondition: {
    id: 'protocolBuilder.dynamicText.deletedCondition',
    defaultMessage: 'Deleted condition',
    description:
      'Shown in place of the rules of an “If” in a piece of text that a participant reads, when the rules that the “If” tests have been deleted from the stage.',
  },
});

/**
 * The variable with the id `variableId`, wherever the codebook has it: on
 * the participant, or on a node or edge type. Variable ids are unique across
 * the codebook.
 */
export const codebookVariable = (
  codebook: Readonly<Codebook> | undefined,
  variableId: string,
): Record<string, unknown> | undefined => {
  if (codebook === undefined) return undefined;
  const owners: unknown[] = [
    codebook.ego,
    ...Object.values(codebook.node ?? {}),
    ...Object.values(codebook.edge ?? {}),
  ];
  for (const owner of owners) {
    const variables = isRecord(owner) ? owner.variables : undefined;
    const variable = isRecord(variables) ? variables[variableId] : undefined;
    if (isRecord(variable)) return variable;
  }
  return undefined;
};

/**
 * The dynamic attribute with this id, whichever owner in the codebook it
 * belongs to: a place about nodes of several types offers those of none, but a
 * rule there can name one.
 */
export const storedDynamicAttribute = (
  codebook: Readonly<Codebook> | undefined,
  id: string,
) =>
  codebook === undefined
    ? undefined
    : definitionOwnersOf(codebook)
        .map((owner) =>
          readOwnProperty(
            ownerDefinitionOf(codebook, owner)?.dynamicAttributes,
            id,
          ),
        )
        .find((definition) => definition !== undefined);

/** A translatable string as it is read, with its language where known. */
type LabelTranslation = Readonly<{
  text: string;
  lang?: string;
  dir?: 'ltr' | 'rtl';
}>;

/** What the names in a text are looked up in. */
type NamingSources = Readonly<{
  context: DynamicValueSiteContext;
  codebook?: Readonly<Codebook> | undefined;
  /** The conditions declared beside the text, by id. */
  conditions?: Readonly<Record<string, unknown>> | undefined;
  /**
   * A translatable string in the language being read, with that language
   * and its direction where the string has a translation.
   */
  labelText?: (label: unknown) => LabelTranslation;
  /**
   * The interface's language and direction, which a pill named in the
   * interface's own words (“Today’s date”) is read in. Without it, pills
   * carry no language.
   */
  interfaceLanguage?: InterfaceLanguage;
}>;

export type ValueNaming = Readonly<{
  /** What a value that this place offers is called. */
  valueLabel: (choice: DynamicValueChoice) => PresentationalText;
  /**
   * What any name the text uses is called: an attribute by its name wherever
   * the codebook still has it, a deleted one as a deleted attribute, a node's
   * Label as "Label", and a dynamic attribute of a codebook entity type by
   * its name. A value of one of two nodes says which node it belongs to.
   */
  recordedLabel: (name: string) => PresentationalText;
  /**
   * What an answer of the attribute that `argument` names is called, by its
   * case key: its option's label, "true" or "false", or a deleted option; or
   * what a case of a contextual value is called. Undefined for a key that
   * chooses no option.
   */
  answerLabel: (
    argument: string,
    key: string,
  ) => PresentationalText | undefined;
  /**
   * What the version of logic on `argument` for any other answer is called,
   * where the value says: for a Boolean contextual value, its `false` case
   * (built-in wording gives `true` and any other value); for a categorical
   * one, its `other` case. Undefined for any other value.
   */
  otherAnswerLabel: (argument: string) => PresentationalText | undefined;
  /** The attribute a value name refers to, at this place or in the codebook. */
  variableOf: (name: string) => Record<string, unknown> | undefined;
  /** The pill the editor draws for a value name. */
  pillFor: (name: string) => VariablePillProps;
  /**
   * A value of one of two nodes (`role`), said of that node: "First node:
   * nickname". A value of any other role is `value` as it is.
   */
  ofEntity: (
    role: DynamicValueRole,
    value: PresentationalText,
  ) => PresentationalText;
  /**
   * The use `id` of a function in the words of its `recordedLabel`, with each
   * node type and edge type that its parameters name as a part of its own.
   * Undefined for a use that is not declared.
   */
  functionParts: (id: string) => readonly FunctionUsePart[] | undefined;
  /** What a node type is called: its name, or its key where it has none. */
  nodeTypeName: (type: string) => string;
  /** What an edge type is called: its name, or its key where it has none. */
  edgeTypeName: (type: string) => string;
}>;

type NamedContextualAttribute =
  | InterviewContextualAttribute
  | NodeContextualAttribute;

/** What each contextual attribute that has a name in text is called. */
const CONTEXTUAL_ATTRIBUTE_NAMES = {
  nodeType: valueNamingMessages.nodeType,
  nodeNumber: valueNamingMessages.nodeNumber,
  protocolName: valueNamingMessages.protocolName,
  interviewLanguage: valueNamingMessages.interviewLanguage,
  interviewId: valueNamingMessages.interviewId,
  today: valueNamingMessages.today,
} as const satisfies Record<NamedContextualAttribute, unknown>;

export const contextualAttributeName = (
  intl: IntlShape,
  attribute: NamedContextualAttribute,
): string => intl.formatMessage(CONTEXTUAL_ATTRIBUTE_NAMES[attribute]);

export const namingFor = (
  intl: IntlShape,
  sources: NamingSources,
): ValueNaming => {
  // The two nodes of a pair, and the two nodes that an edge connects, have
  // the same kinds of value, so a value of either says which node it belongs
  // to; any other value is named by its own name.
  const ofEntity = (
    role: DynamicValueRole,
    value: PresentationalText,
  ): PresentationalText => {
    if (role === 'dyadSource' || role === 'edgeFrom') {
      return intl.formatMessage(valueNamingMessages.firstNodeValue, {
        attribute: presentationalTextValue(value),
      });
    }
    if (role === 'dyadTarget' || role === 'edgeTo') {
      return intl.formatMessage(valueNamingMessages.secondNodeValue, {
        attribute: presentationalTextValue(value),
      });
    }
    return value;
  };
  // The researcher's name for an attribute or a dynamic attribute, not the
  // interface's words.
  const attributeLabel = (
    role: DynamicValueRole,
    attribute: string,
  ): PresentationalText => ofEntity(role, { text: attribute, dir: 'auto' });
  const labelOf = (role: DynamicValueRole): PresentationalText =>
    ofEntity(role, intl.formatMessage(valueNamingMessages.label));
  /** The dynamic attribute of a role's entity type, or of the interview. */
  const codebookDynamicAttribute = (
    parsed: Extract<
      ParsedDynamicValuePath,
      { kind: 'dynamicAttribute' | 'interviewDynamicAttribute' }
    >,
  ) => {
    const definitions =
      parsed.kind === 'dynamicAttribute'
        ? sources.context.dynamicAttributesFor?.(parsed.role)
        : sources.context.interviewDynamicAttributes;
    return (
      readOwnProperty(definitions, parsed.id) ??
      storedDynamicAttribute(sources.codebook, parsed.id)
    );
  };
  const variableOfParsed = (
    parsed: ParsedDynamicValuePath | undefined,
  ): Record<string, unknown> | undefined => {
    if (parsed?.kind !== 'attribute') return undefined;
    const atSite = sources.context.variablesFor(parsed.role)?.[
      parsed.variableId
    ];
    return isRecord(atSite)
      ? atSite
      : codebookVariable(sources.codebook, parsed.variableId);
  };
  /** The options of the attribute or the dynamic attribute that `name` names. */
  const optionsOf = (name: string): readonly unknown[] => {
    const parsed = parseDynamicValueName(name);
    const definition =
      parsed?.kind === 'dynamicAttribute' ||
      parsed?.kind === 'interviewDynamicAttribute'
        ? codebookDynamicAttribute(parsed)
        : variableOfParsed(parsed);
    return definition !== undefined &&
      'options' in definition &&
      Array.isArray(definition.options)
      ? definition.options
      : [];
  };
  // An option's label as the protocol words it, in the language that it is
  // read in, or the researcher's own words where nobody recorded one.
  const optionLabel = (label: unknown): PresentationalText | undefined => {
    const read = sources.labelText?.(label);
    const text = optionLabelText(read?.text ?? '');
    if (text === '') return undefined;
    return read?.lang !== undefined && read.dir !== undefined
      ? { text, lang: read.lang, dir: read.dir }
      : { text, dir: 'auto' };
  };
  const functionUseOf = (id: string): FunctionUse | undefined => {
    const functions = sources.context.functions;
    return readOwnProperty(functions, id);
  };
  // How the built-in wording that the text is binds a contextual value's
  // name, where it binds it.
  const contextualEntryOf = (
    name: string,
  ): ContextualBindingEntry | undefined => {
    const binding = sources.context.contextual;
    return readOwnProperty(binding, name);
  };
  const nodeTypeName = (type: string): string =>
    codebookLabel(sources.codebook?.node?.[type]?.name, type);
  const edgeTypeName = (type: string): string =>
    codebookLabel(sources.codebook?.edge?.[type]?.name, type);
  // What a use of a function reads is called as it is anywhere else, so each
  // value says whose it is. `within` is the uses that this one is inside.
  const functionValueNames = (
    within: ReadonlySet<string>,
  ): FunctionValueNames => ({
    valueName: (name) => {
      const parsed = parseDynamicValueName(name);
      return presentationalTextValue(
        parsed?.kind === 'function'
          ? functionLabel(parsed.id, within)
          : recordedLabel(name),
      );
    },
    nodeTypeName,
    edgeTypeName,
  });
  // A use of a function, with its parameters, said of the node that it is
  // read on where that is one of two nodes.
  const functionLabel = (
    id: string,
    seen: ReadonlySet<string>,
  ): PresentationalText => {
    const use = functionUseOf(id);
    if (use === undefined || seen.has(id)) {
      return intl.formatMessage(valueNamingMessages.deletedFunction);
    }
    const text = functionUseText(
      intl,
      draftOfUse(use),
      functionValueNames(new Set([...seen, id])),
    );
    return 'about' in use ? ofEntity(use.about, text) : text;
  };
  const functionParts = (
    id: string,
  ): readonly FunctionUsePart[] | undefined => {
    const use = functionUseOf(id);
    if (use === undefined) return undefined;
    const parts = functionUseParts(
      intl,
      draftOfUse(use),
      functionValueNames(new Set([id])),
    );
    return 'about' in use
      ? partsOfEntity(parts, (text) =>
          presentationalTextValue(ofEntity(use.about, text)),
        )
      : parts;
  };
  const recordedLabel = (name: string): PresentationalText => {
    const parsed = parseDynamicValueName(name);
    if (parsed === undefined) return { text: name, dir: 'auto' };
    switch (parsed.kind) {
      case 'contextualAttribute': {
        const named = contextualAttributeName(intl, parsed.attribute);
        return 'role' in parsed ? ofEntity(parsed.role, named) : named;
      }
      // A contextual value that the wording does not bind is shown under
      // the name that the text uses, which a researcher can still recognise.
      case 'contextual': {
        const entry = contextualEntryOf(parsed.name);
        return entry === undefined
          ? { text: parsed.name, dir: 'auto' }
          : contextualValueName(intl, entry.value);
      }
      case 'label':
        return labelOf(parsed.role);
      case 'condition':
        return sources.conditions !== undefined &&
          Object.hasOwn(sources.conditions, parsed.conditionId)
          ? booleanValueText(intl, true)
          : intl.formatMessage(valueNamingMessages.deletedCondition);
      case 'dynamicAttribute': {
        // A codebook entity type's, by its name.
        const named = codebookDynamicAttribute(parsed)?.name;
        return named === undefined
          ? intl.formatMessage(valueNamingMessages.deletedDynamicAttribute)
          : attributeLabel(parsed.role, named);
      }
      case 'interviewDynamicAttribute': {
        const named = codebookDynamicAttribute(parsed)?.name;
        return named === undefined
          ? intl.formatMessage(valueNamingMessages.deletedDynamicAttribute)
          : { text: named, dir: 'auto' };
      }
      case 'function':
        return functionLabel(parsed.id, new Set());
      case 'attribute': {
        const variableName = variableOfParsed(parsed)?.name;
        return typeof variableName === 'string' && variableName !== ''
          ? attributeLabel(parsed.role, variableName)
          : intl.formatMessage(valueNamingMessages.deletedAttribute);
      }
      default: {
        const unhandled: never = parsed;
        throw new Error('Unhandled value name', { cause: unhandled });
      }
    }
  };
  const valueLabel = (choice: DynamicValueChoice): PresentationalText => {
    switch (choice.kind) {
      case 'contextualAttribute':
      case 'contextual':
      case 'condition':
      case 'function':
        return recordedLabel(choice.name);
      case 'label':
        return choice.role === undefined
          ? recordedLabel(choice.name)
          : labelOf(choice.role);
      case 'dynamicAttribute':
      case 'attribute':
      default:
        return choice.role === undefined
          ? recordedLabel(choice.name)
          : attributeLabel(
              choice.role,
              choice.variableName ?? choice.variableId,
            );
    }
  };
  const answerLabel = (
    argument: string,
    key: string,
  ): PresentationalText | undefined => {
    const contextual = contextualEntryOf(argument);
    if (contextual !== undefined) {
      return contextualCaseLabel(intl, contextual.value, key);
    }
    if (key === TRUE_CASE || key === FALSE_CASE) {
      return booleanValueText(intl, key === TRUE_CASE);
    }
    const optionId = optionIdFromCaseKey(key);
    if (optionId === undefined) return undefined;
    // A case of a node's type is a node type, which has a name and no label.
    const parsed = parseDynamicValueName(argument);
    if (
      parsed?.kind === 'contextualAttribute' &&
      parsed.attribute === 'nodeType'
    ) {
      return { text: nodeTypeName(optionId), dir: 'auto' };
    }
    const option = optionsOf(argument).find(
      (each) => isRecord(each) && each.id === optionId,
    );
    if (!isRecord(option)) {
      return intl.formatMessage(valueNamingMessages.deletedOption);
    }
    return (
      optionLabel(option.label) ?? { text: String(option.value), dir: 'auto' }
    );
  };
  const otherAnswerLabel = (
    argument: string,
  ): PresentationalText | undefined => {
    const entry = contextualEntryOf(argument);
    if (entry === undefined) return undefined;
    const { type } = CONTEXTUAL_VALUES[entry.value];
    if (type === 'boolean') {
      return contextualCaseLabel(intl, entry.value, FALSE_CASE);
    }
    return type === 'categorical'
      ? contextualCaseLabel(intl, entry.value, 'other')
      : undefined;
  };
  const pillFor = (name: string): VariablePillProps => {
    const parsed = parseDynamicValueName(name);
    const label = recordedLabel(name);
    // The interface's words in the interface's language; a name that
    // someone wrote in its own direction.
    const language =
      sources.interfaceLanguage === undefined
        ? {}
        : interfaceLanguage(label, sources.interfaceLanguage);
    const shown = { name: presentationalTextValue(label), ...language };
    switch (parsed?.kind) {
      case 'contextualAttribute':
        return {
          ...shown,
          kind: variablePillKindOf(
            CONTEXTUAL_ATTRIBUTES[parsed.attribute].type,
          ),
        };
      case 'label':
        return { ...shown, kind: 'label' };
      case 'condition':
        return { ...shown, kind: 'boolean' };
      case 'dynamicAttribute':
      case 'interviewDynamicAttribute': {
        const attribute = codebookDynamicAttribute(parsed);
        return attribute === undefined
          ? { ...shown, missing: true }
          : {
              ...shown,
              kind: variablePillKindOf(attribute.type),
              dynamic: true,
            };
      }
      case 'attribute': {
        const variable = variableOfParsed(parsed);
        return variable === undefined
          ? { ...shown, missing: true }
          : {
              ...shown,
              kind: variablePillKindOf(
                typeof variable.type === 'string' ? variable.type : undefined,
              ),
            };
      }
      case 'function':
        return functionUseOf(parsed.id) === undefined
          ? { ...shown, kind: 'function', missing: true }
          : { ...shown, kind: 'function' };
      case 'contextual': {
        const entry = contextualEntryOf(parsed.name);
        return entry === undefined
          ? { ...shown, missing: true }
          : {
              ...shown,
              kind: variablePillKindOf(CONTEXTUAL_VALUES[entry.value].type),
            };
      }
      case undefined:
      default:
        return { ...shown, missing: true };
    }
  };
  return {
    valueLabel,
    recordedLabel,
    answerLabel,
    otherAnswerLabel,
    variableOf: (name) => variableOfParsed(parseDynamicValueName(name)),
    pillFor,
    ofEntity,
    functionParts,
    nodeTypeName,
    edgeTypeName,
  };
};
