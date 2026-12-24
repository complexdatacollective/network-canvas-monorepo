import {
  type ReactNode,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  type LocalizedStringRewrite,
  stageAfterLanguageChange,
} from '@codaco/protocol-builder-core/operations/localeOperations';
import {
  collectLocalizedStrings,
  type CurrentProtocol,
  type LanguageChange,
  type LocalizedStringHit,
  type Stage,
  textPlaceOf,
} from '@codaco/protocol-validation';

import { useStageEditorForm } from '../form/stageEditorContext.ts';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import BuilderSection from '../sections/BuilderSection.tsx';
import type { StageFormDraft, StageIdentity } from '../stageDocument.ts';
import { useOpenStageStore } from './openStageStore.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.stageLanguages.title',
    defaultMessage: 'Languages',
    description:
      'Heading of the stage editor section listing the languages a participant can choose between on a language chooser stage.',
  },
  description: {
    id: 'protocolBuilder.stageLanguages.description',
    defaultMessage:
      '{count, plural, =1 {This protocol is written in one language, so participants will see it as their only choice. Add languages to give them more to choose from.} other {Participants choose from every language this protocol is written in.}} Changes here apply to the whole protocol, as they do on the Languages page.',
    description:
      'Description of the stage editor section listing the languages a participant can choose between. count is how many languages the protocol has. The Languages page is the page of the same name in the project navigation.',
  },
});

/**
 * The part of the stage's draft that a change to the protocol's languages
 * concerns, for the list that makes the change.
 */
export type StageLanguagesDraft = Readonly<{
  /** The localized strings that the stage's draft contains. */
  texts: readonly LocalizedStringHit[];
  /** The draft, and its position among the stages. */
  stage?: Readonly<{ index: number; stage: Stage }>;
  /** Makes a change of language in the draft as well. */
  rewrite: (rewrite: LocalizedStringRewrite, change: LanguageChange) => void;
}>;

const NO_TEXTS: readonly LocalizedStringHit[] = [];

/**
 * Where the protocol holds the stage, or where it will once it is saved.
 * A stage still being created goes after the others.
 */
const stageIndexIn = ({ stages }: CurrentProtocol, stageId: string): number => {
  const index = stages.findIndex((stage) => stage.id === stageId);
  return index === -1 ? stages.length : index;
};

/**
 * Applies a language change to the stage's fields as the editor holds them,
 * so the wording Network Canvas supplies, such as the heading, is shown in
 * the stage's languages after the change.
 */
const rewriteStageFields = (
  identity: StageIdentity,
  fields: StageFormDraft,
  rewrite: LocalizedStringRewrite,
  change: LanguageChange,
): StageFormDraft => {
  const stage = { ...fields, type: identity.type };
  const rewritten = stageAfterLanguageChange(stage, rewrite, change);
  if (rewritten === stage) return fields;
  const { type: _type, ...rewrittenFields } = rewritten;
  return rewrittenFields;
};

/**
 * The protocol's languages, on the stage where participants choose between
 * them. The host draws the list and makes the changes, as on its Languages
 * page.
 *
 * The stage open here is the one stage whose text is not all in the protocol,
 * so its unsaved text counts when a removal is checked, and a removal or a
 * change of language rewrites it as it rewrites the protocol.
 */
export default function StageLanguagesSection({
  renderLanguages,
}: Readonly<{
  renderLanguages: (draft: StageLanguagesDraft) => ReactNode;
}>) {
  const intl = useAppIntl();
  const { identity, mapDocuments } = useStageEditorForm();
  const languageCount = useEditorProtocol(
    ({ localization }) => localization.locales.length,
  );
  const stageIndex = useEditorProtocol((protocol) =>
    stageIndexIn(protocol, identity.id),
  );
  const openStage = useOpenStageStore();
  const readStage = () => openStage.getSnapshot().stage;
  const stage = useSyncExternalStore(openStage.subscribe, readStage, readStage);

  // At the paths the protocol holds the stage at, so a text the protocol
  // already has counts once.
  const texts = useMemo(
    () =>
      stage === undefined
        ? NO_TEXTS
        : collectLocalizedStrings({ stages: [stage] }).map((hit) => {
            const path = ['stages', stageIndex, ...hit.path.slice(2)];
            return { ...hit, path, place: textPlaceOf(path) };
          }),
    [stage, stageIndex],
  );

  const rewrite = useCallback(
    (textRewrite: LocalizedStringRewrite, change: LanguageChange) => {
      mapDocuments((fields) =>
        rewriteStageFields(identity, fields, textRewrite, change),
      );
    },
    [identity, mapDocuments],
  );

  const draft = useMemo<StageLanguagesDraft>(
    () => ({
      texts,
      ...(stage === undefined ? {} : { stage: { index: stageIndex, stage } }),
      rewrite,
    }),
    [rewrite, stage, stageIndex, texts],
  );

  return (
    <BuilderSection
      sectionKey="languages"
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, {
        count: languageCount,
      })}
    >
      {renderLanguages(draft)}
    </BuilderSection>
  );
}
