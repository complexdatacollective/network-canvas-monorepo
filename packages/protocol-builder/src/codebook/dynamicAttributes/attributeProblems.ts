import {
  createMessageError,
  defineMessages,
  type IntlShape,
} from '@codaco/app-i18n/messages';
import {
  type Codebook,
  definitionReads,
  readsReachedFrom,
  type Stage,
  withoutUnusedTextDefinitions,
  isDynamicAttributeType,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';
import { normalizeForComparison, readOwnProperty } from '@codaco/shared-consts';

import { encryptionBlockersOf } from '../../editors/anonymisation/encryptionBlockers.ts';
import type { TextDefinitions } from '../../fields/dynamicText/editorEnvironment.ts';
import {
  nestedIdOf,
  parameterProblemError,
  parameterProblemOf,
  pillUses,
  type ValueDraft,
} from '../../fields/dynamicText/functionPill.ts';
import {
  variableNameRefusal,
  variableNameScope,
} from '../../fields/variableNameRules.ts';
import { isOptionList } from '../../form/arrayFields/Options.tsx';
import { codebookDefinitionProblems } from '../../localization/dynamicAttributeProblems.ts';
import type { DynamicAttributeResult } from '../../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { codebookWithOwner } from '../codebookOwners.ts';
import {
  asBooleanDraft,
  asOptionCases,
  asValueCases,
  asValueDraft,
  type AttributeForm,
  attributeFromForm,
  booleanHasRules,
  type CasesDraft,
  caseKeysIn,
  chosenOption,
  dependsOnRules,
  everyCaseHasRules,
  type FormField,
  isCompleteValue,
  isNoValue,
  UNCHOSEN,
  VALUE_PARAMETERS,
  type ValueType,
} from './attributeForm.ts';
import { ownerTypeName } from './attributePlaces.ts';
import type { EditedAttribute } from './ownerValues.ts';

const messages = defineMessages({
  nameRequired: {
    id: 'protocolBuilder.dynamicAttribute.nameRequired',
    defaultMessage: 'Enter a name.',
    description:
      'Shown under the name of a dynamic attribute when it is empty.',
  },
  nameTaken: {
    id: 'protocolBuilder.dynamicAttribute.nameTaken',
    defaultMessage: 'An attribute named “{name}” already exists.',
    description:
      'Shown under the name of a dynamic attribute when another attribute that is exported with it has that name. name is what the researcher typed.',
  },
  nameTakenByLayout: {
    id: 'protocolBuilder.dynamicAttribute.nameTakenByLayout',
    defaultMessage: 'A layout named “{name}” already exists.',
    description:
      'Shown under the name of a dynamic attribute of a node type when a layout in the codebook has that name. A layout is a named set of positions in which the participant places nodes. name is what the researcher typed.',
  },
  nameReserved: {
    id: 'protocolBuilder.dynamicAttribute.nameReserved',
    defaultMessage:
      'The name “label” is reserved for the label that every node type has. Choose another name.',
    description:
      'Shown under the name of a dynamic attribute of a node type when the researcher names it “label”. Keep “label” in English, because the name that is refused is the English word.',
  },
  typeRequired: {
    id: 'protocolBuilder.dynamicAttribute.typeRequired',
    defaultMessage: 'Select a type.',
    description:
      'Shown under the control that chooses the type of a dynamic attribute when none has been chosen.',
  },
  parameters: {
    id: 'protocolBuilder.dynamicAttribute.incompleteParameters',
    defaultMessage: 'Complete the parameters that are marked above.',
    description:
      'Shown under the value of a dynamic attribute when a parameter of one of its functions has no value, or has a value that is not allowed. The parameter itself says what is wrong.',
  },
  cases: {
    id: 'protocolBuilder.dynamicAttribute.incompleteCases',
    defaultMessage: 'Give each case at least one rule and a value.',
    description:
      'Shown under the cases of a dynamic attribute when one of them has no rules or no value. Each case is one of the alternatives, chosen by its rules.',
  },
  rules: {
    id: 'protocolBuilder.dynamicAttribute.rulesRequired',
    defaultMessage: 'Add at least one rule.',
    description:
      'Shown under the rules of a Boolean dynamic attribute when there are none.',
  },
  readsEncrypted: {
    id: 'protocolBuilder.dynamicAttribute.readsEncryptedInUse',
    defaultMessage:
      'This value uses the encrypted {count, plural, one {attribute} other {attributes}} {attributes}, but the answers to an encrypted attribute cannot be used by {places}. Choose another value, or change those first.',
    description:
      'Shown when a researcher saves a dynamic attribute that is already used, after changing its value so that it reads an encrypted answer. An encrypted answer cannot be read without the participant’s passphrase, so the rules and functions that use the dynamic attribute would no longer work. count is how many encrypted attributes it reads; attributes is their names, each in quotation marks. places is a list of what uses the dynamic attribute in that way, such as: a rule in the stage “Who knows whom”, and the dynamic attribute “age group”.',
  },
  quoted: {
    id: 'protocolBuilder.dynamicAttribute.quotedName',
    defaultMessage: '“{name}”',
    description:
      'The name of an attribute in quotation marks, inside a sentence. Use the quotation marks of your language.',
  },
  stageRule: {
    id: 'protocolBuilder.dynamicAttribute.usedByStageRule',
    defaultMessage:
      '{count, plural, one {a rule in the stage “{name}”} other {# rules in the stage “{name}”}}',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why its value cannot be changed. name is the name of a stage, one screen of the interview.',
  },
  stageFunction: {
    id: 'protocolBuilder.dynamicAttribute.usedByStageFunction',
    defaultMessage: 'a function in the stage “{name}”',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why its value cannot be changed. name is the name of a stage, one screen of the interview.',
  },
  ownerRule: {
    id: 'protocolBuilder.dynamicAttribute.usedByOwnerRule',
    defaultMessage:
      '{entity, select, node {{count, plural, one {a rule in the label or a dynamic attribute of the node type “{type}”} other {# rules in the label or the dynamic attributes of the node type “{type}”}}} edge {{count, plural, one {a rule in a dynamic attribute of the edge type “{type}”} other {# rules in the dynamic attributes of the edge type “{type}”}}} ego {{count, plural, one {a rule in a dynamic attribute of the ego} other {# rules in the dynamic attributes of the ego}}} other {{count, plural, one {a rule in a dynamic attribute of the interview} other {# rules in the dynamic attributes of the interview}}}}',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why its value cannot be changed. entity is node, edge, ego (the participant) or interview; type is the name of the node or edge type; count is how many rules there are.',
  },
  ownerFunction: {
    id: 'protocolBuilder.dynamicAttribute.usedByOwnerFunction',
    defaultMessage:
      '{entity, select, node {a function in the label or a dynamic attribute of the node type “{type}”} edge {a function in a dynamic attribute of the edge type “{type}”} ego {a function in a dynamic attribute of the ego} other {a function in a dynamic attribute of the interview}}',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why its value cannot be changed. entity is node, edge, ego (the participant) or interview; type is the name of the node or edge type.',
  },
  otherAttribute: {
    id: 'protocolBuilder.dynamicAttribute.usedByOther',
    defaultMessage: 'the dynamic attribute “{name}”',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why its value cannot be changed: another dynamic attribute. name is its name.',
  },
});

/** The owner as it will be once `result` is saved as the attribute `id`. */
const ownerWith = (
  { codebook, owner, id }: EditedAttribute,
  { attribute, conditions, functions }: DynamicAttributeResult,
): Readonly<Record<string, unknown>> => {
  const stored = ownerDefinitionOf(codebook, owner);
  return {
    ...stored,
    dynamicAttributes: { ...stored?.dynamicAttributes, [id]: attribute },
    conditions: { ...stored?.conditions, ...conditions },
    functions: { ...stored?.functions, ...functions },
  };
};

/** The codebook as it will be once `result` is saved. */
export const codebookWithResult = (
  edited: EditedAttribute,
  result: DynamicAttributeResult,
): Codebook =>
  codebookWithOwner(edited.codebook, edited.owner, ownerWith(edited, result));

/** What is wrong with one value, encoded: it, or a parameter beneath it. */
const valueProblem = (
  type: ValueType,
  draft: ValueDraft,
): string | undefined => {
  const problem = parameterProblemOf(VALUE_PARAMETERS[type], draft.value);
  if (problem !== undefined) return parameterProblemError(problem);
  const rootId = nestedIdOf(draft.value);
  return rootId !== undefined && pillUses(rootId, draft) === undefined
    ? createMessageError(messages.parameters)
    : undefined;
};

/** What is wrong with cases, encoded, where not every one is complete. */
const casesProblem = <Outcome>(
  cases: CasesDraft<Outcome> | undefined,
  isComplete: (outcome: Outcome) => boolean,
): string | undefined =>
  cases !== undefined &&
  everyCaseHasRules(cases) &&
  caseKeysIn(cases).every((key) => {
    const outcome = cases.outcomes[key];
    return outcome !== undefined && isComplete(outcome);
  })
    ? undefined
    : createMessageError(messages.cases);

/** The field of a type in which its value is, whose rules choose it or not. */
const valueFieldOf = (form: AttributeForm): FormField | undefined => {
  const { type } = form;
  if (!isDynamicAttributeType(type)) return undefined;
  if (type === 'boolean') return 'rules';
  if (type === 'categorical') return 'optionCases';
  return dependsOnRules(form, type) ? `${type}Cases` : `${type}Value`;
};

/** What the form's value still needs, encoded, if it needs anything. */
const incompleteValue = (form: AttributeForm): string | undefined => {
  const { type } = form;
  if (!isDynamicAttributeType(type)) return undefined;
  switch (type) {
    case 'boolean': {
      const rules = asBooleanDraft(form.rules);
      return rules !== undefined && booleanHasRules(rules)
        ? undefined
        : createMessageError(messages.rules);
    }
    case 'categorical': {
      const options = isOptionList(form.options) ? form.options : [];
      return casesProblem(
        asOptionCases(form.optionCases),
        (outcome) =>
          isNoValue(outcome) || chosenOption(outcome, options) !== undefined,
      );
    }
    case 'text':
    case 'number':
    case 'datetime':
    default:
      return dependsOnRules(form, type)
        ? casesProblem(
            asValueCases(form[`${type}Cases`]),
            (outcome) => isNoValue(outcome) || isCompleteValue(type, outcome),
          )
        : valueProblem(type, asValueDraft(form[`${type}Value`]) ?? UNCHOSEN);
  }
};

/**
 * What is wrong with the value of the form, encoded, if anything is: what it
 * still needs, or, once it is complete, the first thing that the schema refuses
 * in it. Its field shows it as the researcher leaves it, and Save asks again.
 */
export const attributeValueProblem = (
  form: AttributeForm,
  edited: EditedAttribute,
  definitions: TextDefinitions,
): Readonly<{ field: FormField; message: string }> | undefined => {
  const field = valueFieldOf(form);
  if (field === undefined) return undefined;
  const incomplete = incompleteValue(form);
  if (incomplete !== undefined) return { field, message: incomplete };
  const result = attributeFromForm(form, definitions);
  const problem =
    result === undefined
      ? undefined
      : codebookDefinitionProblems(
          edited.owner,
          ownerWith(edited, result),
          edited.codebook,
        ).find(({ definition }) => definition === edited.id);
  return problem === undefined
    ? undefined
    : { field, message: problem.message };
};

export const typeRequiredError = createMessageError(messages.typeRequired);
export const nameRequiredError = createMessageError(messages.nameRequired);

/**
 * Why the attribute cannot have the name `typed`, or undefined where it can:
 * another attribute or a layout has it, or the export would write two things
 * to one column. An empty name is refused by the field.
 */
export const attributeNameProblem = (
  intl: IntlShape,
  typed: string,
  { codebook, owner, id }: EditedAttribute,
  type: string | undefined,
): string | undefined => {
  if (typed.trim() === '') return undefined;
  const name = typed.trim();
  const compared = normalizeForComparison(name);
  if (owner.entity === 'node' && compared === 'label') {
    return createMessageError(messages.nameReserved);
  }
  // The interview's attributes are exported with those of the ego.
  const scope = variableNameScope(
    codebook,
    'type' in owner ? owner : { entity: 'ego' },
  );
  const isTaken = (held: Readonly<{ name: string }>) =>
    normalizeForComparison(held.name) === compared;
  if (scope.variables.some((held) => held.id !== id && isTaken(held))) {
    return createMessageError(messages.nameTaken, { name });
  }
  if (scope.layouts.some(isTaken)) {
    return createMessageError(messages.nameTakenByLayout, { name });
  }
  return variableNameRefusal(typed, {
    scope,
    excluding: id,
    ...(type !== undefined && { type }),
    intl,
  });
};

/**
 * Why a dynamic attribute that is already used cannot have the value of
 * `result`, or undefined where it can: the value reads an encrypted answer, and
 * a rule, a parameter that decides what a function reads, or a dynamic
 * attribute that is not Text reads the attribute. Names each of them. The owner
 * is judged as a save would write it: in its editor's draft, a rule stays after
 * what used it has been deleted.
 */
export const encryptedUseProblem = (
  intl: IntlShape,
  edited: EditedAttribute,
  result: DynamicAttributeResult,
  stages: readonly Readonly<Stage>[],
): string | undefined => {
  const { owner, id } = edited;
  const codebook = codebookWithOwner(
    edited.codebook,
    owner,
    withoutUnusedTextDefinitions(ownerWith(edited, result), undefined),
  );
  const encrypted = new Map<string, string>();
  for (const read of readsReachedFrom(
    codebook,
    definitionReads(codebook, { owner, kind: 'dynamicAttribute', id }),
  )) {
    if (read.kind !== 'attribute' || read.presenceOnly) continue;
    const variable = readOwnProperty(
      ownerDefinitionOf(codebook, read.subject)?.variables,
      read.id,
    );
    if (variable?.encrypted === true) encrypted.set(read.id, variable.name);
  }
  // Every rule and function that compared one of those answers was refused
  // before, so whatever does now does so through this attribute.
  const places = new Set<string>();
  const ownerValues = (each: CodebookSubject) => ({
    entity: each.entity,
    type: ownerTypeName(codebook, each),
  });
  for (const variableId of encrypted.keys()) {
    const blockers = encryptionBlockersOf(stages, codebook, variableId);
    for (const { stage, count } of blockers.stageRules) {
      places.add(
        intl.formatMessage(messages.stageRule, { name: stage.label, count }),
      );
    }
    for (const stage of blockers.stageFunctions) {
      places.add(
        intl.formatMessage(messages.stageFunction, { name: stage.label }),
      );
    }
    for (const { owner: each, count } of blockers.ownerRules) {
      places.add(
        intl.formatMessage(messages.ownerRule, { ...ownerValues(each), count }),
      );
    }
    for (const each of blockers.ownerFunctions) {
      places.add(intl.formatMessage(messages.ownerFunction, ownerValues(each)));
    }
    for (const name of blockers.dynamicAttributes) {
      places.add(intl.formatMessage(messages.otherAttribute, { name }));
    }
  }
  return places.size === 0
    ? undefined
    : intl.formatMessage(messages.readsEncrypted, {
        count: encrypted.size,
        attributes: intl.formatList(
          [...encrypted.values()].map((name) =>
            intl.formatMessage(messages.quoted, { name }),
          ),
          { type: 'conjunction' },
        ),
        places: intl.formatList([...places], { type: 'conjunction' }),
      });
};
