import { useContext, useMemo, useState } from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextOutsideHistory } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  type Functions,
  type LocaleTag,
} from '@codaco/protocol-validation';

import {
  asConditionDraft,
  type ConditionDraft,
  conditionAboutChoices,
} from '../../localization/conditionText.ts';
import {
  type DynamicValueChoice,
  dynamicValueChoices,
} from '../../localization/dynamicValueCatalog.ts';
import { resolveTranslation } from '../../localization/localizedText.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import {
  type ConditionScope,
  ruleReadingOf,
} from '../../rules/conditionScope.ts';
import { shortConditionSentence } from '../../rules/shortRuleSentence.ts';
import { useDefinitionsHistory } from './definitionsHistory.ts';
import {
  type DynamicTextEnvironment,
  type EditorEntity,
  EditorOwnerContext,
  type FunctionRuleSource,
  type TextDefinitions,
  type TextOwner,
  type WithheldEntity,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import type { DynamicMessageSite } from './messageSite.ts';
import { createNewConditionalSections } from './newConditionalSections.ts';
import { namingFor, type ValueNaming } from './valueNaming.ts';

const NOTHING: Readonly<Record<string, unknown>> = Object.freeze({});

/**
 * The roles in the order in which the text names the entities in context:
 * the node or edge that it is about, then the participant (as the Insert
 * attribute menu lists them).
 */
const ENTITY_ORDER: readonly DynamicValueRole[] = [
  'node',
  'focal',
  'dyadSource',
  'dyadTarget',
  'edge',
  'edgeFrom',
  'edgeTo',
  'ego',
];

/** The entity of `role` at a site, with its codebook type. */
const entityOf = (
  context: DynamicValueSiteContext,
  role: DynamicValueRole,
): EditorEntity => {
  const type = context.entityTypeOf?.(role);
  return {
    role,
    entity: role === 'ego' ? 'ego' : role === 'edge' ? 'edge' : 'node',
    ...(type !== undefined && { type }),
    ...(context.placedRole === role && { placed: true }),
  };
};

/** The entities in context at a site, with their codebook types. */
export const entitiesInContext = (
  context: DynamicValueSiteContext,
): EditorEntity[] =>
  ENTITY_ORDER.filter((role) => context.roles.has(role)).map((role) =>
    entityOf(context, role),
  );

/**
 * The entities that a site's stage offers in another setting, with the
 * reason that they are not offered here, in the order of `ENTITY_ORDER`.
 */
const withheldEntitiesOf = (
  context: DynamicValueSiteContext,
): WithheldEntity[] =>
  ENTITY_ORDER.flatMap((role) => {
    const withheld = context.withheldRoles?.get(role);
    return withheld === undefined || context.roles.has(role)
      ? []
      : [{ ...entityOf(context, role), withheld }];
  });

/**
 * Where the entity of `role` comes in the order in which the text names the
 * entities in context.
 */
export const entityRank = (role: DynamicValueRole): number =>
  ENTITY_ORDER.indexOf(role);

/** Who a text at a site belongs to, where nothing above the editor says. */
const ownerOfSite = (context: DynamicValueSiteContext): TextOwner => {
  if (context.codebookEntity === undefined) return { kind: 'stage' };
  const type = context.entityTypeOf?.(context.codebookEntity);
  return {
    kind: 'codebook',
    entity: context.codebookEntity,
    ...(type !== undefined && { type }),
  };
};

type EditorEnvironmentOptions = Readonly<{
  site: DynamicMessageSite;
  locale: LocaleTag;
  readOnly: boolean;
  disabled?: boolean | undefined;
  /** For the text of a form: the attribute each of its fields collects. */
  formFieldVariable?: ((fieldId: string) => string | undefined) | undefined;
}>;

export type EditorEnvironmentState = Readonly<{
  environment: DynamicTextEnvironment;
  naming: ValueNaming;
  choices: readonly DynamicValueChoice[];
  /**
   * What every pill says, so a renamed attribute, a renamed dynamic
   * attribute or another language redraws the pills of a document already
   * open.
   */
  pillLabelsKey: string;
  /**
   * The history of the owner's definitions that this editor's field takes
   * in (its `outsideHistory`), where the owner keeps one: see
   * `useDefinitionsHistory`.
   */
  outsideHistory: RichTextOutsideHistory | undefined;
}>;

/**
 * What the views of a text's editor know about where the text is
 * (`DynamicTextEnvironment`), from the text's site: how its values are
 * named, what it can show, the conditions declared beside it and what writes
 * them. Every editor of researcher text that shows values builds it here: a
 * text's own editor and the editor of number wording.
 */
export function useEditorEnvironment({
  site,
  locale,
  readOnly,
  disabled,
  formFieldVariable,
}: EditorEnvironmentOptions): EditorEnvironmentState {
  const intl = useAppIntl();
  const appDirection = useAppDirection();
  const { localization } = useEditingLanguage();
  const { context } = site;
  // The owner that the editor is inside, which declares the text's
  // conditions and functions; else what the site gives of them, which can
  // be read and whose conditions can be written.
  const givenOwner = useContext(EditorOwnerContext);
  const definitions: TextDefinitions = givenOwner?.definitions ?? {
    conditions: site.conditions?.values ?? NOTHING,
    functions: context.functions ?? NOTHING,
  };
  const conditionValues = definitions.conditions;
  // An owner whose definitions are only read: the text's logic is read from
  // them and only its wording can be changed.
  const ownerOnlyRead =
    givenOwner !== null && givenOwner.writeDefinitions === undefined;
  const editable = !readOnly && disabled !== true;
  // Each write is a step of this editor's undo history, where the owner
  // keeps one (`useDefinitionsHistory`).
  const definitionsHistory = useDefinitionsHistory(givenOwner, editable);
  const writeDefinitions = editable
    ? (definitionsHistory?.writeDefinitions ?? givenOwner?.writeDefinitions)
    : undefined;
  const setConditions =
    readOnly || ownerOnlyRead
      ? undefined
      : writeDefinitions === undefined
        ? site.conditions?.set
        : (next: Readonly<Record<string, unknown>>) =>
            writeDefinitions((current) => ({ ...current, conditions: next }));
  const subject = site.conditions?.subject;
  const refuses = site.conditions?.refuses;
  const codebook = site.conditions?.codebook;
  const aboutChoices = conditionAboutChoices(context, subject);
  const allowEgoRules =
    site.conditions?.allowEgoRules === true && context.roles.has('ego');
  // An “If” can be written where conditions can be, and where there is
  // something for its rules to be about: an entity, a dynamic attribute of the
  // interview, or the result of a function, which can always be added where the
  // functions of the owner can be written.
  const writesConditions =
    setConditions !== undefined &&
    (aboutChoices.length > 0 ||
      allowEgoRules ||
      writeDefinitions !== undefined ||
      Object.keys(codebook?.interview?.dynamicAttributes ?? {}).length > 0);
  const [newSections] = useState(createNewConditionalSections);
  const [casesAtOpening, setCasesAtOpening] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const labelTranslation = (label: unknown) =>
    label === undefined
      ? { text: '' }
      : resolveTranslation(label, localization, locale);
  const labelText = (label: unknown): string => labelTranslation(label).text;
  const naming = namingFor(intl, {
    context,
    codebook,
    conditions: conditionValues,
    labelText: labelTranslation,
    interfaceLanguage: { lang: intl.locale, dir: appDirection },
  });
  const offered = dynamicValueChoices(context);
  const { mayShow } = site;
  const choices =
    mayShow === undefined
      ? offered
      : offered.filter((choice) => mayShow(choice.name));
  const entities = entitiesInContext(context);
  const functionRules: FunctionRuleSource = {
    naming,
    choices,
    entities,
    codebook,
    functions: functionsOf(definitions.functions),
    ...(refuses !== undefined && { refuses }),
    ...(writeDefinitions !== undefined && {
      add: (uses: Functions) => {
        writeDefinitions((current) => ({
          ...current,
          functions: { ...current.functions, ...uses },
        }));
      },
    }),
  };
  const scope: ConditionScope = {
    aboutChoices,
    codebook,
    subject,
    allowEgoRules,
    functionRules,
    // Where the conditions are written through this editor's undo history.
    undoable: definitionsHistory !== null,
  };
  const sentenceOf = (condition: ConditionDraft): string =>
    shortConditionSentence(
      intl,
      condition,
      ruleReadingOf(scope, condition.about, { localization, locale }),
    );

  const environment: DynamicTextEnvironment = {
    locale,
    defaultLocale: localization?.defaultLocale ?? locale,
    naming,
    choices,
    owner: givenOwner?.owner ?? ownerOfSite(context),
    definitions,
    ...(writeDefinitions !== undefined && { writeDefinitions }),
    entities,
    withheldEntities: withheldEntitiesOf(context),
    codebook,
    conditions: {
      values: conditionValues,
      ...(setConditions !== undefined && { set: setConditions }),
      scope,
      writes: writesConditions,
    },
    isForm: formFieldVariable !== undefined,
    ...(formFieldVariable !== undefined && { formFieldVariable }),
    editable,
    changesLogic: editable && !ownerOnlyRead,
    labelText,
    conditionSentence: (conditionId) =>
      sentenceOf(
        asConditionDraft(
          Object.hasOwn(conditionValues, conditionId)
            ? conditionValues[conditionId]
            : undefined,
        ),
      ),
    newSections,
    casesAtOpening,
    setCasesAtOpening,
  };

  const pillLabelsKey = useMemo(
    () =>
      JSON.stringify([
        locale,
        intl.locale,
        appDirection,
        choices.map((choice) => [
          choice.name,
          presentationalTextValue(naming.valueLabel(choice)),
        ]),
        // The names of the codebook's dynamic attributes, which their pills
        // show, and of every use of a function, which its pill shows with its
        // settings.
        [...context.roles].map((role) => context.dynamicAttributesFor?.(role)),
        context.interviewDynamicAttributes,
        Object.keys(context.functions ?? {}).map((id) =>
          presentationalTextValue(
            naming.recordedLabel(dynamicValueNameFor({ kind: 'function', id })),
          ),
        ),
      ]),
    [locale, intl.locale, appDirection, choices, naming, context],
  );

  return {
    environment,
    naming,
    choices,
    pillLabelsKey,
    outsideHistory: definitionsHistory?.history,
  };
}
