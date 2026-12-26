import { type RefObject, useCallback, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppErrorMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { suppliedWordingIn } from '@codaco/interview/supplied-wording';
import { getAllVariablesByUUID } from '@codaco/protocol-builder-core/derived/usage';
import {
  getLocaleRemovalImpact,
  localeRemoval,
  type LocaleRemovalImpact,
  type LocalizedStringRewrite,
  type RemovedFormField,
  movedLocale,
  unchangedText,
  withoutLocale,
} from '@codaco/protocol-builder-core/operations/localeOperations';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import {
  collectLocalizedStrings,
  type CurrentProtocol,
  type LanguageChange,
  type LocaleTag,
  type LocalizedStringHit,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import { useLanguageName } from '../display/useLanguageName.ts';
import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';
import { describeEditFailure } from './describeEditFailure.ts';
import { getLanguageChoices } from './languageChoices.ts';
import { chosenLanguages, LanguagePicker } from './LanguagePicker.tsx';
import { quotedAttributeList } from './quotedAttribute.ts';
import { useBaseLanguageOffer } from './useBaseLanguageOffer.tsx';

const messages = defineMessages({
  addTitle: {
    id: 'protocolBuilder.languages.languageActions.addTitle',
    defaultMessage: 'Add languages',
    description: 'Title of the dialog that adds languages to a protocol.',
  },
  addDescription: {
    id: 'protocolBuilder.languages.languageActions.addDescription',
    defaultMessage:
      'Participants can take the interview in any of the protocol’s languages. Until you translate the wording into a new language, participants who use it see the closest translation available instead.',
    description: 'Explanation in the dialog that adds languages to a protocol.',
  },
  addSubmit: {
    id: 'protocolBuilder.languages.languageActions.addSubmit',
    defaultMessage: 'Add languages',
    description: 'Submit button of the dialog that adds languages.',
  },
  languagesLabel: {
    id: 'protocolBuilder.languages.languageActions.languagesLabel',
    defaultMessage: 'Languages',
    description: 'Label of the searchable list of languages to add.',
  },
  changeTitle: {
    id: 'protocolBuilder.languages.languageActions.changeTitle',
    defaultMessage: 'Change {language} to a different language',
    description:
      'Title of the dialog that records the translations of one protocol language as another language. language is the name of the language being changed.',
  },
  changeDescription: {
    id: 'protocolBuilder.languages.languageActions.changeDescription',
    defaultMessage:
      'Use this when the wording recorded as {language} is really written in another language, for example in a protocol upgraded from an older version. Everything recorded as {language} is recorded as the language you choose instead. Wording you wrote or changed moves as it is, without being translated or deleted. Built-in wording you haven’t changed becomes Network Canvas’s version of it in the language you choose. Any built-in wording that Network Canvas doesn’t have in that language is removed, and you’ll need to write it.',
    description:
      'Explanation in the dialog that records the translations of one protocol language as another language. language is the name of the language being changed. Built-in wording is the text Network Canvas supplies, such as button labels and the closing screen. Text the researcher wrote, or built-in wording they reworded, keeps its words and moves to the chosen language. Built-in wording they have not changed is replaced, item by item, with Network Canvas’s wording in the chosen language; an item Network Canvas has no wording for in that language is removed, and the researcher must write it.',
  },
  languageLabel: {
    id: 'protocolBuilder.languages.languageActions.languageLabel',
    defaultMessage: 'Language',
    description:
      'Label of the list of languages in the dialog that records the translations of a protocol language as another language.',
  },
  chooseALanguage: {
    id: 'protocolBuilder.languages.languageActions.chooseALanguage',
    defaultMessage: 'Choose a language',
    description:
      'Placeholder of the list of languages that the translations of a protocol language can be recorded as.',
  },
  chooseOne: {
    id: 'protocolBuilder.languages.languageActions.chooseOne',
    defaultMessage: 'Choose a language.',
    description:
      'Error when the dialog that records the translations of a protocol language as another language is submitted without a language.',
  },
  changeSubmit: {
    id: 'protocolBuilder.languages.languageActions.changeSubmit',
    defaultMessage: 'Change language',
    description:
      'Submit button of the dialog that records the translations of a protocol language as another language.',
  },
  removeTitle: {
    id: 'protocolBuilder.languages.languageActions.removeTitle',
    defaultMessage: 'Remove {language}?',
    description:
      'Title of the confirmation before a language is removed from a protocol.',
  },
  removeDescription: {
    id: 'protocolBuilder.languages.languageActions.removeDescription',
    defaultMessage:
      '{count, plural, =0 {There are no {language} translations yet, so nothing will be deleted.} one {The # translation written in {language} will be deleted.} other {All # translations written in {language} will be deleted.}} Participants will no longer be able to choose this language.',
    description:
      'Confirmation before a language is removed. count is how many translations are deleted; language is the language name.',
  },
  removeDescriptionWithFields: {
    id: 'protocolBuilder.languages.languageActions.removeDescriptionWithFields',
    defaultMessage:
      '{count, plural, one {The # translation written in {language} will be deleted.} other {All # translations written in {language} will be deleted.}} {removedFields} Participants will no longer be able to choose this language.',
    description:
      'Confirmation before a language is removed when some form fields are only in the forms in that language. count is how many translations are deleted; language is the language name; removedFields is one or more whole sentences, one for each stage, that name the fields that will be removed (see removedFieldsOnStage).',
  },
  removedFieldsOnStage: {
    id: 'protocolBuilder.languages.languageActions.removedFieldsOnStage',
    defaultMessage:
      '{fieldCount, plural, one {The field that collects {attributes} on the “{stage}” stage is only in the {language} form, so it will be removed.} other {The fields that collect {attributes} on the “{stage}” stage are only in the {language} form, so they will be removed.}}',
    description:
      'One sentence in the confirmation before a language is removed, for one stage whose form has fields that are only in the form in that language. fieldCount is how many of the stage’s fields are removed; attributes is a list of the names of the attributes that those fields collect, each in quotation marks, such as “age” and “gender”; stage is the name of the stage; language is the language name.',
  },
  removeConfirm: {
    id: 'protocolBuilder.languages.languageActions.removeConfirm',
    defaultMessage: 'Remove language',
    description: 'Confirm button that removes a language from a protocol.',
  },
  notSaved: {
    id: 'protocolBuilder.languages.languageActions.notSaved',
    defaultMessage: 'The languages were not changed',
    description:
      'Title of the dialog shown when a change to the languages of a protocol, such as adding a language, could not be saved. The reason is given under it.',
  },
  close: {
    id: 'protocolBuilder.languages.languageActions.close',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog shown when a change to the languages of a protocol could not be saved.',
  },
});

const NO_TEXTS: readonly LocalizedStringHit[] = [];

const wholeProtocol = (protocol: CurrentProtocol) => protocol;

const followUnchanged = () => ({ rewrite: unchangedText });

/**
 * A stage open in the stage editor while the protocol's languages change.
 *
 * Its unsaved text is not in the protocol, so a removal has to count it too,
 * and a removal or a change of language has to reach it as well: otherwise the
 * next save writes a language the protocol no longer has.
 */
export type OpenStageDraft = Readonly<{
  /** The stage's texts as the editor holds them, at the stage's own paths. */
  texts: readonly LocalizedStringHit[];
  /**
   * The stage as the editor holds it, and where the protocol holds it or will
   * once it is saved. Network Canvas's wording for the stage's texts is that
   * of this stage: the protocol may hold no stage there yet.
   */
  stage?: Readonly<{ index: number; stage: unknown }>;
  /**
   * Applies a change the protocol has just taken to the open stage: `rewrite`
   * moves or removes its translations, and `change` is the change to the
   * protocol's languages, which the wording Network Canvas supplies follows.
   */
  rewrite: (rewrite: LocalizedStringRewrite, change: LanguageChange) => void;
}>;

/**
 * The control a dialog hands focus back to when it closes, asked for only then:
 * the control that asked for the change may be gone by that time.
 */
export type ReturnFocus = () => HTMLElement | null;

/**
 * `fields`, in groups of the fields of one form, in the order that the
 * first field of each form comes.
 */
const fieldsByForm = (
  fields: readonly RemovedFormField[],
): RemovedFormField[][] => {
  const groups = new Map<string, RemovedFormField[]>();
  for (const field of fields) {
    const key = JSON.stringify(field.form);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [field]);
    else group.push(field);
  }
  return [...groups.values()];
};

/**
 * The dialogs behind each change to a protocol's languages. Each change is
 * one protocol edit, so it is one undo step, and one that is not saved says
 * why. A dialog returns focus to `returnFocus` while it is still in the page,
 * and otherwise to `finalFocus`.
 */
export const useLanguageActions = (
  finalFocus: RefObject<HTMLElement | null>,
  draft?: OpenStageDraft,
) => {
  const intl = useAppIntl();
  const host = useEditorHost();
  const { openDialog, confirm } = useDialog();
  const protocol = useEditorProtocol(wholeProtocol);
  const languageName = useLanguageName();
  const offerBaseLanguage = useBaseLanguageOffer();
  const declared = protocol.localization.locales;
  const draftTexts = draft?.texts ?? NO_TEXTS;
  const draftStage = draft?.stage;
  const rewriteDraft = draft?.rewrite;

  const protocolTexts = useMemo(
    () => collectLocalizedStrings(protocol),
    [protocol],
  );
  const texts = useMemo(
    () => [...protocolTexts, ...draftTexts],
    [draftTexts, protocolTexts],
  );

  // Network Canvas's own wording for a place: a text it words is not left
  // empty by removing the only language the researcher reworded it in. Read
  // from the protocol with the open stage in its place, as the stage's texts
  // are: a stage being created is not in the protocol yet.
  const suppliedWording = useMemo(() => {
    if (draftStage === undefined) return suppliedWordingIn(protocol);
    const stages: unknown[] = [...protocol.stages];
    stages[draftStage.index] = draftStage.stage;
    return suppliedWordingIn({ ...protocol, stages });
  }, [draftStage, protocol]);

  /** The name of the attribute `variable`, as the codebook has it. */
  const attributeName = useCallback(
    (variable: string | undefined) =>
      variable === undefined
        ? undefined
        : getAllVariablesByUUID(protocol.codebook)[variable]?.name,
    [protocol],
  );

  /**
   * The name of the stage that contains the form at `form`: the open stage's
   * unsaved name for the stage open in an editor.
   */
  const stageName = useCallback(
    (form: readonly (string | number)[]) => {
      const [root, index] = form;
      if (root !== 'stages' || typeof index !== 'number') return '';
      const stage =
        draftStage?.index === index ? draftStage.stage : protocol.stages[index];
      return isRecord(stage) && typeof stage.label === 'string'
        ? stage.label
        : '';
    },
    [draftStage, protocol],
  );

  /**
   * What removing `locale` would delete, unsaved stage text included, judged
   * as the protocol and the open stage would be stored once it is removed
   * (`localeRemoval`).
   */
  const removalImpact = useCallback(
    (locale: LocaleTag): LocaleRemovalImpact =>
      getLocaleRemovalImpact(texts, locale, suppliedWording, () =>
        localeRemoval(protocol, locale, draftStage),
      ),
    [draftStage, protocol, suppliedWording, texts],
  );

  /**
   * Makes `operation` one edit of the protocol, and carries it into the open
   * stage: `follow` is how the stage's own translations change, given the
   * protocol's languages before and after, and is left out for an operation
   * that changes no text. Answers with why nothing was
   * saved, which leaves the stage untouched, or null.
   */
  const change = useCallback(
    async (
      operation: ProtocolOperation,
      follow?: (languages: Omit<LanguageChange, 'renamed'>) => Readonly<{
        rewrite: LocalizedStringRewrite;
        renamed?: LanguageChange['renamed'];
      }>,
    ): Promise<string | null> => {
      const before = host.protocol.getSnapshot().protocol.localization;
      const outcome = await host.edit(operation);
      if (outcome.status !== 'saved') return describeEditFailure(outcome);
      const after = outcome.protocol.localization;
      if (follow === undefined) return null;
      const { rewrite, renamed } = follow({ before, after });
      rewriteDraft?.(rewrite, { before, after, renamed });
      return null;
    },
    [host, rewriteDraft],
  );

  /** `change`, with a dialog that says why when nothing was saved. */
  const changeOrExplain = useCallback(
    async (...edit: Parameters<typeof change>) => {
      const failure = await change(...edit);
      if (failure === null) return;
      await openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: intl.formatMessage(messages.notSaved),
        description: <AppErrorMessage error={failure} />,
        actions: {
          primary: { label: intl.formatMessage(messages.close), value: true },
        },
        finalFocus,
      });
    },
    [change, finalFocus, intl, openDialog],
  );

  const focusAfter = useCallback(
    (returnFocus?: ReturnFocus) => () => {
      const target = returnFocus?.();
      return target?.isConnected ? target : finalFocus.current;
    },
    [finalFocus],
  );

  const availableChoices = useCallback(
    (declaredLocales: readonly LocaleTag[]) =>
      getLanguageChoices(intl.locale).filter(
        (choice) => !declaredLocales.includes(choice.locale),
      ),
    [intl.locale],
  );

  const addLanguages = useCallback(async () => {
    const values = await openDialog({
      type: 'form',
      title: intl.formatMessage(messages.addTitle),
      description: intl.formatMessage(messages.addDescription),
      submitLabel: intl.formatMessage(messages.addSubmit),
      finalFocus,
      children: (
        <LanguagePicker
          label={intl.formatMessage(messages.languagesLabel)}
          choices={availableChoices(declared)}
          unavailable={declared}
          initialValue={[]}
        />
      ),
    });
    if (!values) return;
    const locales = chosenLanguages(values);
    if (locales.length === 0) return;
    const bases = await offerBaseLanguage(locales, declared);
    await changeOrExplain(
      { type: 'addLocales', locales: [...locales, ...bases] },
      followUnchanged,
    );
  }, [
    availableChoices,
    changeOrExplain,
    declared,
    finalFocus,
    intl,
    offerBaseLanguage,
    openDialog,
  ]);

  /** Makes `locale` the language participants start in. */
  const setDefaultLanguage = useCallback(
    (locale: LocaleTag) => {
      void changeOrExplain(
        { type: 'setDefaultLocale', locale },
        followUnchanged,
      );
    },
    [changeOrExplain],
  );

  /** Names the protocol's fallback language. */
  const setFallbackLanguage = useCallback(
    (locale: LocaleTag) => {
      void changeOrExplain({ type: 'setFallbackLocale', locale });
    },
    [changeOrExplain],
  );

  /**
   * Records the text of `from` as another language: every translation, the
   * declaration and the default move together to the language chosen.
   */
  const changeLanguage = useCallback(
    async (from: LocaleTag, returnFocus?: ReturnFocus) => {
      const language = languageName(from);
      const values = await openDialog({
        type: 'form',
        title: intl.formatMessage(messages.changeTitle, { language }),
        description: intl.formatMessage(messages.changeDescription, {
          language,
        }),
        submitLabel: intl.formatMessage(messages.changeSubmit),
        finalFocus: focusAfter(returnFocus),
        children: (
          <LanguagePicker
            single
            label={intl.formatMessage(messages.languageLabel)}
            choices={availableChoices(declared)}
            unavailable={declared}
            initialValue={[]}
            placeholder={intl.formatMessage(messages.chooseALanguage)}
            requiredMessage={intl.formatMessage(messages.chooseOne)}
          />
        ),
      });
      if (!values) return;
      const [tag] = chosenLanguages(values);
      if (tag === undefined) return;
      await changeOrExplain(
        { type: 'changeLocale', from, to: tag },
        ({ before, after }) => {
          // The language as the protocol now declares it: the tag after
          // canonicalisation, where the language it replaces was.
          const to = after.locales[before.locales.indexOf(from)] ?? tag;
          return { rewrite: movedLocale(from, to), renamed: { [from]: to } };
        },
      );
    },
    [
      availableChoices,
      changeOrExplain,
      declared,
      focusAfter,
      intl,
      languageName,
      openDialog,
    ],
  );

  const removeLanguage = useCallback(
    async (locale: LocaleTag, returnFocus?: ReturnFocus) => {
      const language = languageName(locale);
      const { translationCount, removedFields } = removalImpact(locale);
      await confirm({
        title: intl.formatMessage(messages.removeTitle, { language }),
        description:
          removedFields.length === 0
            ? intl.formatMessage(messages.removeDescription, {
                count: translationCount,
                language,
              })
            : intl.formatMessage(messages.removeDescriptionWithFields, {
                count: translationCount,
                language,
                // One sentence for each stage, which has one form in each
                // language.
                removedFields: fieldsByForm(removedFields)
                  .map((fields) =>
                    intl.formatMessage(messages.removedFieldsOnStage, {
                      fieldCount: fields.length,
                      attributes: quotedAttributeList(
                        intl,
                        fields.map(
                          (field) =>
                            attributeName(field.variable) ?? field.fieldId,
                        ),
                      ),
                      stage: stageName(fields[0]?.form ?? []),
                      language,
                    }),
                  )
                  .join(' '),
              }),
        confirmLabel: intl.formatMessage(messages.removeConfirm),
        intent: 'destructive',
        finalFocus: focusAfter(returnFocus),
        onConfirm: async () => {
          const failure = await change(
            { type: 'removeLocale', locale },
            () => ({
              rewrite: withoutLocale(locale),
            }),
          );
          if (failure !== null) throw new Error(failure);
        },
      });
    },
    [
      change,
      confirm,
      focusAfter,
      intl,
      languageName,
      removalImpact,
      attributeName,
      stageName,
    ],
  );

  return {
    addLanguages,
    changeLanguage,
    removeLanguage,
    removalImpact,
    setDefaultLanguage,
    setFallbackLanguage,
  };
};
