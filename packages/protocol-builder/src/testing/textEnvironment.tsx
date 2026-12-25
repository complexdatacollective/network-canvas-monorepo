import { type ComponentProps, type ReactNode, useState } from 'react';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type {
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';

import {
  type DynamicTextEnvironment,
  DynamicTextEnvironmentContext,
} from '../fields/dynamicText/editorEnvironment.ts';
import { createNewConditionalSections } from '../fields/dynamicText/newConditionalSections.ts';
import { entitiesInContext } from '../fields/dynamicText/useEditorEnvironment.ts';
import { useSiteReading } from '../fields/dynamicText/useSiteReading.ts';
import { dynamicValueChoices } from '../localization/dynamicValueCatalog.ts';
import {
  ProtocolLocalizationProvider,
  useEditingLanguage,
} from '../localization/ProtocolLocalization.tsx';
import type { ConditionScope } from '../rules/conditionScope.ts';

type Conditions = Readonly<Record<string, unknown>>;

const NO_NEW_SECTIONS = createNewConditionalSections();

/**
 * Gives the settings of logic the environment that they need
 * (`DynamicTextEnvironment`), and an owner that keeps their conditions, with
 * no rich text editor around them: as the cases of a dynamic attribute are
 * edited. `scope` says what the rules can be about, and the attributes of
 * its subject are what an answer or a number can be read from.
 */
export function TextEnvironment({
  scope,
  initialConditions = {},
  onConditions,
  changesLogic = true,
  children,
}: Readonly<{
  scope: ConditionScope;
  initialConditions?: Conditions;
  /** Told the owner's conditions each time they change. */
  onConditions?: (conditions: Conditions) => void;
  /** Whether the logic can be changed, not only read. */
  changesLogic?: boolean;
  children: ReactNode;
}>) {
  const { localization, locale } = useEditingLanguage();
  const editing = locale ?? 'en';
  const [conditions, setConditions] = useState(initialConditions);
  const { codebook, subject, aboutChoices, allowEgoRules, functionRules } =
    scope;
  const typeOf = (role: DynamicValueRole) =>
    role === 'ego' || subject === undefined || !('type' in subject)
      ? undefined
      : subject.type;
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>([
      ...aboutChoices,
      ...(allowEgoRules ? (['ego'] as const) : []),
    ]),
    entityTypeOf: typeOf,
    variablesFor: (role) => {
      if (role === 'ego') return codebook?.ego?.variables ?? {};
      const type = typeOf(role);
      if (type === undefined || subject === undefined) return {};
      return codebook?.[subject.entity]?.[type]?.variables ?? {};
    },
    functions: functionRules?.functions ?? {},
  };
  const { naming, labelText, conditionSentence } = useSiteReading({
    context,
    codebook,
    subject,
    conditions,
    functions: functionRules?.functions ?? {},
    locale: editing,
  });
  const environment: DynamicTextEnvironment = {
    locale: editing,
    defaultLocale: localization?.defaultLocale ?? editing,
    naming,
    choices: dynamicValueChoices(context),
    conditions: {
      values: conditions,
      set: (next) => {
        setConditions(next);
        onConditions?.(next);
      },
      scope,
      writes: changesLogic,
    },
    owner: { kind: 'stage' },
    definitions: { conditions, functions: context.functions ?? {} },
    entities: entitiesInContext(context),
    codebook,
    isForm: false,
    editable: true,
    changesLogic,
    labelText,
    conditionSentence,
    newSections: NO_NEW_SECTIONS,
    casesAtOpening: new Set(),
    setCasesAtOpening: () => undefined,
  };
  return (
    <DynamicTextEnvironmentContext value={environment}>
      {children}
    </DynamicTextEnvironmentContext>
  );
}

/**
 * `TextEnvironment` for a story, with what a stage editor gives around it: a
 * protocol written in English only, and the dialogs that its rules open.
 */
export function TextEnvironmentStoryHost(
  props: ComponentProps<typeof TextEnvironment>,
) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <TextEnvironment {...props} />
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}
