import { useCallback, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useField } from '@codaco/fresco-ui/form/hooks/useField';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';
import {
  type FinishMode,
  FinishModeSchema,
  type FinishOutcome,
  FinishOutcomeSchema,
  assetBlocksInMessage,
  type LocaleTag,
  type StageSubject,
} from '@codaco/protocol-validation';

import { READ_ONLY_MESSAGE } from '../form/readOnlyRefusal.ts';
import { REQUIRED } from '../form/requiredField.ts';
import {
  type StageFormStoreApi,
  useStageEditorForm,
} from '../form/stageEditorContext.ts';
import { useStageValue } from '../form/stageFormHooks.ts';
import {
  draftComposerNodeTypes,
  draftSubjectNodeTypes,
} from '../sections/useStageSubject.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import {
  proposeStageLabel,
  type StageLabelPanel,
} from './proposeStageLabel.ts';
import { stageNameLanguageOf } from './stageNameLanguage.ts';

/** What the three stage-name hooks share, and nothing a host calls. */

/** Where the stage's own name lives in the stage document. */
export const LABEL = 'label';

/** What `NodePanelsSection`'s row template writes for a panel left alone. */
const INTERVIEW_NETWORK = 'existing';

export const stageNameMessages = defineMessages({
  stageName: {
    id: 'protocolBuilder.stageName.name',
    defaultMessage: 'Stage name',
    description:
      'Accessible name of the field holding the researcher-authored name of the stage being edited. A stage is one step of an interview.',
  },
  placeholder: {
    id: 'protocolBuilder.stageName.placeholder',
    defaultMessage: 'Enter stage name...',
    description: 'Placeholder for the researcher-authored stage name field.',
  },
  quotedName: {
    id: 'protocolBuilder.stageName.quoted',
    defaultMessage: '"{stageName}"',
    description:
      'One name in quotation marks, as it appears in a list inside a sentence: usually the name of a stage, such as one of the stages that contain a rule, and sometimes a value that the researcher typed, such as an option value that a rule compares answers with. Use the quotation marks that your language puts around a quoted name. stageName is the name or value exactly as the researcher wrote it, and is not translated. A stage is one step of an interview.',
  },
});

/**
 * This edit's memory of who last wrote the name — the one thing the document
 * cannot say. A non-empty name this editor did not generate reads as the
 * researcher's, which is the safe direction. Keyed on the FORM STORE because
 * the hooks that read it may be mounted apart, and the store is this edit's.
 * It is forgotten when the editor is torn down, because the form empties its
 * values then and the store lives on.
 */
export type StageNameOwnership = {
  /** The name on the stage now is the researcher's, not this editor's. */
  isCustom: boolean;
  /** The last value this editor wrote as a proposal, if any. */
  lastGenerated: string | undefined;
  /**
   * The language `lastGenerated` was written in (`useStageNameLocale`). One
   * written before the language that names stages changed is no longer the
   * proposal for this stage (see `generatedProposal`).
   */
  lastGeneratedIn: LocaleTag | undefined;
};

const ownershipByForm = new WeakMap<StageFormStoreApi, StageNameOwnership>();

export function stageNameOwnership(
  storeApi: StageFormStoreApi,
): StageNameOwnership {
  const existing = ownershipByForm.get(storeApi);
  if (existing !== undefined) return existing;
  const fresh: StageNameOwnership = {
    isCustom: false,
    lastGenerated: undefined,
    lastGeneratedIn: undefined,
  };
  ownershipByForm.set(storeApi, fresh);
  return fresh;
}

/**
 * What this editor last proposed, if that was in `namingLocale`, the language
 * that names stages now (`useStageNameLocale`). After that language changes
 * mid-edit there is nothing it has proposed in the new one, so the name
 * still waiting to be saved is proposed afresh instead of being mistaken for
 * the researcher's.
 */
export function generatedProposal(
  ownership: StageNameOwnership,
  namingLocale: LocaleTag | undefined,
): string | undefined {
  return ownership.lastGeneratedIn === namingLocale
    ? ownership.lastGenerated
    : undefined;
}

/**
 * Takes back a proposal made in a language that has since stopped being the
 * language that names stages (`namingLocale`), while the stage is still being
 * created: for example after the researcher changes the language of
 * Architect's interface. The old proposal is this editor's own name, not the
 * researcher's, so it goes and the stage is named afresh: in the new
 * language, or not at all when Network Canvas has no wording in it.
 *
 * Only when the name is still exactly the proposal. A name the researcher
 * typed or has taken over is never touched. Returns whether it removed one.
 */
export function releaseSupersededProposal(
  storeApi: StageFormStoreApi,
  namingLocale: LocaleTag | undefined,
): boolean {
  const ownership = stageNameOwnership(storeApi);
  const { lastGenerated, lastGeneratedIn } = ownership;
  if (
    ownership.isCustom ||
    lastGenerated === undefined ||
    lastGeneratedIn === namingLocale
  ) {
    return false;
  }
  const state = storeApi.getState();
  if (state.getValue(LABEL) !== lastGenerated) return false;
  state.setFieldValue(LABEL, '');
  ownership.lastGenerated = undefined;
  ownership.lastGeneratedIn = undefined;
  return true;
}

export function forgetStageNameOwnership(storeApi: StageFormStoreApi): void {
  ownershipByForm.delete(storeApi);
}

/**
 * How the name is written, whoever is writing it, so the read-only refusal and
 * the ownership record are decided once. A spectator is refused HERE rather
 * than by the control being disabled, because a host that renders no control
 * still has a rename to offer.
 *
 * `as` says whose the resulting name is: a `proposed` write may be replaced by
 * the next recomputation, a `chosen` one never is.
 *
 * Either way `next` is the whole name, one plain string that is not
 * translated, whatever language the researcher is editing the protocol in. A
 * proposal is in the language that names stages (`useStageNameLocale`). Once
 * the researcher keeps it, it is theirs like a name they typed.
 */
export type StageNameWriter = (next: string, as: 'proposed' | 'chosen') => void;

export function useStageNameWriter(): StageNameWriter {
  const { storeApi, readOnly, reportRefusedWrite } = useStageEditorForm();
  const namingLocale = useStageNameLocale();

  return useCallback(
    (next, as) => {
      if (readOnly) {
        reportRefusedWrite(READ_ONLY_MESSAGE);
        return;
      }
      if (as === 'proposed') {
        const ownership = stageNameOwnership(storeApi);
        ownership.lastGenerated = next;
        ownership.lastGeneratedIn = namingLocale;
        ownership.isCustom = false;
      }
      storeApi.getState().setFieldValue(LABEL, next);
    },
    [namingLocale, readOnly, reportRefusedWrite, storeApi],
  );
}

/**
 * The language that a stage's proposed name is written in now: the language
 * of Architect's interface, or the protocol's default language where Network
 * Canvas supplies no wording in that one (`stageNameLanguageOf`). `undefined`
 * when nothing is proposed.
 */
export function useStageNameLocale(): LocaleTag | undefined {
  const { locale } = useAppIntl();
  const { localization } = useProtocolContext();
  return stageNameLanguageOf(localization, locale)?.locale;
}

/**
 * Registers the stage's name with the form, and answers with the binding.
 *
 * Called by BOTH name hooks: registration is what puts the name among the
 * paths a submit may write, and a host that draws no control still renames
 * from a menu. Fresco counts holders, so the two compose.
 */
export function useStageNameRegistration(): ReturnType<typeof useField> {
  const { readOnly } = useStageEditorForm();

  // Disabled from the EDIT, not from `FieldsDisabled`: the shell wraps only
  // the sections in that, and the title is drawn outside it.
  return useField({
    name: LABEL,
    required: REQUIRED,
    disabled: readOnly,
    // No requiredness marker: `StageNameField` renders none, because the
    // outline reads requiredness off fields inside a SECTION and the name is
    // drawn outside every one. `aria-required` says it instead.
    renderedElements: { label: true, error: true },
  });
}

/**
 * What this stage would be called if nobody had named it, right now, in the
 * language that names stages (`useStageNameLocale`); undefined when Network
 * Canvas supplies no wording in either language that may name it, in which
 * case the researcher names the stage.
 */
export function useProposedStageLabel(): string | undefined {
  const { identity } = useStageEditorForm();
  const { locale: appLocale } = useAppIntl();
  const protocolContext = useProtocolContext();
  const draft = useStageNameSources();

  return useMemo(
    () =>
      proposeStageLabel(
        {
          id: identity.id,
          type: identity.type,
          subject: draft.subject,
          shownAssets: draft.shownAssets,
          panels: draft.panels,
          mode: draft.mode,
          outcome: draft.outcome,
        },
        protocolContext,
        appLocale,
      ),
    [appLocale, draft, identity, protocolContext],
  );
}

/** The name as the form holds it right now. */
export function useLiveStageLabel(): string {
  const value = useStageValue(LABEL);
  return typeof value === 'string' ? value : '';
}

/** Everything about the stage being edited that its proposed name reads. */
type StageNameSources = Readonly<{
  subject: StageSubject | undefined;
  shownAssets: readonly string[] | undefined;
  panels: StageLabelPanel[] | undefined;
  mode: FinishMode | undefined;
  outcome: FinishOutcome | undefined;
}>;

/**
 * The draft as it stands right now, for the values a name is built from.
 *
 * Read through the package's one draft-value hook, so a proposed name sees
 * what every section sees — including a subject only the committed draft holds
 * because the section owning it has not been opened.
 *
 * Parsed inside one memo keyed on the RAW values: each reader builds a fresh
 * object, so parsing per render would re-derive the name per render.
 */
function useStageNameSources(): StageNameSources {
  const rawSubject = useStageValue('subject');
  const rawNodes = useStageValue('nodes');
  const rawContent = useStageValue('content');
  const rawPanels = useStageValue('panels');
  const rawMode = useStageValue('mode');
  const rawOutcome = useStageValue('outcome');

  return useMemo(
    () => ({
      subject: readSubject(rawSubject) ?? readComposerSubject(rawNodes),
      shownAssets: readShownAssets(rawContent),
      panels: readPanels(rawPanels),
      mode: FinishModeSchema.safeParse(rawMode).data,
      outcome: FinishOutcomeSchema.safeParse(rawOutcome).data,
    }),
    [rawContent, rawMode, rawNodes, rawOutcome, rawPanels, rawSubject],
  );
}

/**
 * A Network Composer has no subject: the node types its node entries name
 * stand in for one, so a stage that adds one node type is named for it.
 */
function readComposerSubject(nodes: unknown): StageSubject | undefined {
  const types = draftComposerNodeTypes(nodes);
  return types === undefined
    ? undefined
    : { entity: 'node', types: [...types] };
}

function readSubject(value: unknown): StageSubject | undefined {
  if (typeof value !== 'object' || value === null || !('entity' in value)) {
    return undefined;
  }
  const { entity } = value;
  if (entity === 'ego') return { entity: 'ego' };
  if (entity === 'node') {
    const types = draftSubjectNodeTypes(value);
    return types === undefined ? undefined : { entity, types: [...types] };
  }
  if (entity !== 'edge') return undefined;
  if (!('type' in value) || typeof value.type !== 'string') return undefined;
  return { entity, type: value.type };
}

/**
 * The files an Information page shows: each one its text names as a block,
 * in any of its languages, since a file only one language shows is still a
 * file the page shows. `undefined` for a stage with no such text.
 */
function readShownAssets(value: unknown): readonly string[] | undefined {
  const content = asLocalizedString(value);
  if (!content) return undefined;
  return Object.values(content).flatMap((message) =>
    assetBlocksInMessage(message).map(({ block }) => block.assetId),
  );
}

/**
 * The panels the stage offers beside its question. One with no source chosen
 * counts as drawing on the interview's own network, which is what the stage
 * will hold once it is saved.
 */
function readPanels(value: unknown): StageLabelPanel[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const panels: StageLabelPanel[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const dataSource =
      'dataSource' in entry &&
      typeof entry.dataSource === 'string' &&
      entry.dataSource !== ''
        ? entry.dataSource
        : INTERVIEW_NETWORK;
    panels.push({ dataSource });
  }
  return panels;
}
