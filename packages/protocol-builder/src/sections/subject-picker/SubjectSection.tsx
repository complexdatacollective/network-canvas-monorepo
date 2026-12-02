import { type ReactNode, useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import { nodeTypeCapabilityOf } from '@codaco/protocol-validation';
import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';

import { oneToManyTypesWithoutPartner } from '../../editors/one-to-many-dyad-census/sections/oneToManyConnection.ts';
import {
  type EntitySubject,
  EntitySubjectPickerField,
  type EntityTypeChangeConfirmation,
} from '../../fields/EntityTypePickerField.tsx';
import { REQUIRED } from '../../form/requiredField.ts';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import {
  stageAnswerAt,
  useAskStageHasAnyValue,
} from '../../form/stageFormHooks.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import BuilderSection from '../BuilderSection.tsx';
import NetworkFilterSection from '../network-filter/NetworkFilterSection.tsx';
import type { SectionKey } from '../sectionKeys.ts';
import {
  presetsDescribeNodeType,
  promptsDescribeNodeType,
  promptsNameOneToManyType,
  promptsNeedingNodeType,
} from './subjectReset.ts';
import {
  useResetStageOnSubjectChange,
  useSubjectChangeDiscards,
} from './useResetStageOnSubjectChange.ts';

/** What this stage works on. Ego stages have no type to pick, so no section. */
export type SubjectEntity = EntitySubject['entity'];

const messages = defineMessages({
  nodeTitle: {
    id: 'protocolBuilder.subjectSection.nodeTitle',
    defaultMessage: 'Node setup',
    description:
      'Heading of the section where a researcher says which kind of network member this step of the interview is about. A node is one member of the network a participant describes.',
  },
  nodeDescription: {
    id: 'protocolBuilder.subjectSection.nodeDescription',
    defaultMessage: 'Choose the node type that this stage creates.',
    description:
      'Description of the node-type section on a stage where the participant adds people or places to the network. A stage is one step of an interview.',
  },
  nodeFieldLabel: {
    id: 'protocolBuilder.subjectSection.nodeFieldLabel',
    defaultMessage: 'Node type',
    description:
      'Label of the control choosing which kind of network member this step of the interview is about. The same words as the section heading, and translated once for each: the heading names the part of the stage, and this names the control.',
  },
  nodeFieldHint: {
    id: 'protocolBuilder.subjectSection.nodeFieldHint',
    defaultMessage: 'Select the type of node that this stage will create.',
    description:
      'Guidance under the node-type control on a stage where the participant adds people or places to the network.',
  },
  nodeChangeTitle: {
    id: 'protocolBuilder.subjectSection.nodeChangeTitle',
    defaultMessage: 'Change node type?',
    description:
      'Title of the confirmation raised when a researcher picks a different kind of network member for a stage that is already configured for the one it has.',
  },
  nodeChangeDescription: {
    id: 'protocolBuilder.subjectSection.nodeChangeDescription',
    defaultMessage:
      'Everything else on this stage describes the node type it works with now, and choosing a different type removes all of it.',
    description:
      'Body of the confirmation raised when a researcher picks a different kind of network member for a stage that is already configured. A stage is one step of an interview.',
  },
  nodeChangeConfirm: {
    id: 'protocolBuilder.subjectSection.nodeChangeConfirm',
    defaultMessage: 'Change the node type',
    description:
      'Button that goes ahead with changing the kind of network member a stage works with, throwing away the configuration that described the previous one.',
  },
  nodeFirstChoiceTitle: {
    id: 'protocolBuilder.subjectSection.nodeFirstChoiceTitle',
    defaultMessage: 'Choose the node type?',
    description:
      'Title of the confirmation raised when a researcher picks the first kind of network member for a stage that has none yet, but that has already been configured. A stage is one step of an interview.',
  },
  nodeFirstChoiceDescription: {
    id: 'protocolBuilder.subjectSection.nodeFirstChoiceDescription',
    defaultMessage:
      'Everything else on this stage was configured without a node type, and choosing one removes all of it.',
    description:
      'Body of the confirmation raised when a researcher picks the first kind of network member for a stage that has none yet, but that has already been configured. A stage is one step of an interview.',
  },
  nodeFirstChoiceConfirm: {
    id: 'protocolBuilder.subjectSection.nodeFirstChoiceConfirm',
    defaultMessage: 'Choose the node type',
    description:
      'Button that goes ahead with choosing the first kind of network member a stage works with, throwing away the configuration entered before it.',
  },
  nodesDescription: {
    id: 'protocolBuilder.subjectSection.nodesDescription',
    defaultMessage: 'Choose the node types that this stage shows.',
    description:
      'Description of the node-type section in the stage editor, read by the researcher designing a stage that can show more than one kind of network member, such as people and places together. A stage is one step of an interview.',
  },
  nodesFieldLabel: {
    id: 'protocolBuilder.subjectSection.nodesFieldLabel',
    defaultMessage: 'Node types',
    description:
      'Label of the group of tick boxes in the stage editor where the researcher chooses which kinds of network member a stage shows, on a stage that can show more than one. Plural form of the "Node type" label.',
  },
  nodesFieldHint: {
    id: 'protocolBuilder.subjectSection.nodesFieldHint',
    defaultMessage:
      'Select each type of node that this stage shows. The prompts on this stage can sort and highlight each type separately.',
    description:
      'Guidance under the control in the stage editor where the researcher chooses which kinds of network member a stage shows, on a stage that can show more than one. Read by the researcher designing the stage. Prompts are the questions or tasks the stage sets the participant.',
  },
  narrativeNodesFieldHint: {
    id: 'protocolBuilder.subjectSection.narrativeNodesFieldHint',
    defaultMessage:
      'Select each type of node that this stage shows. Each preset on this stage can highlight each type separately.',
    description:
      'Guidance under the control in the stage editor where the researcher chooses which kinds of network member a Narrative stage shows. Read by the researcher designing the stage. A preset is one saved view of the network that the interviewer can switch to; to highlight is to make some people or places stand out in that view.',
  },
  nodeRemoveTitle: {
    id: 'protocolBuilder.subjectSection.nodeRemoveTitle',
    defaultMessage: 'Remove this node type?',
    description:
      'Title of the confirmation raised when a researcher removes one of several kinds of network member a stage shows, and the stage has settings about that kind.',
  },
  nodeRemoveDescription: {
    id: 'protocolBuilder.subjectSection.nodeRemoveDescription',
    defaultMessage:
      'Prompts on this stage highlight or sort this node type. Removing it from the stage removes those settings. The settings for the other node types are kept.',
    description:
      'Body of the confirmation raised when a researcher removes one of several kinds of network member a stage shows. Prompts are the questions or tasks the stage sets the participant; to highlight is to mark the people or places a participant taps, and to sort is to set the order in which they are listed.',
  },
  nodeRemoveFocalDescription: {
    id: 'protocolBuilder.subjectSection.nodeRemoveFocalDescription',
    defaultMessage:
      'Prompts on this stage use this node type as a focal or a listed node type, or highlight or sort it. Removing it from the stage removes those settings. The settings for the other node types are kept.',
    description:
      'Body of the confirmation raised when a researcher removes one of several kinds of network member that a One-to-Many Dyad Census stage shows. Prompts are the questions that the stage asks the participant. A focal node type is a kind of network member whose members each take a turn as the person or place that the question is about, and a listed node type is a kind whose members the participant selects from a list. To highlight is to mark the people or places a participant taps, and to sort is to set the order in which they are listed.',
  },
  nodeRemovePresetsDescription: {
    id: 'protocolBuilder.subjectSection.nodeRemovePresetsDescription',
    defaultMessage:
      'Presets on this stage highlight this node type. Removing it from the stage removes those settings. The settings for the other node types are kept.',
    description:
      'Body of the confirmation that the researcher sees in the stage editor when they remove one of several kinds of network member a Narrative stage shows. A preset is one saved view of the network that the interviewer can switch to; to highlight is to make some people or places stand out in that view.',
  },
  nodeRemoveConfirm: {
    id: 'protocolBuilder.subjectSection.nodeRemoveConfirm',
    defaultMessage: 'Remove the node type',
    description:
      'Button in the confirmation the researcher sees in the stage editor, which goes ahead with removing one of several kinds of network member a stage shows, along with the settings its prompts have about that kind.',
  },
  nodeRemoveLastTitle: {
    id: 'protocolBuilder.subjectSection.nodeRemoveLastTitle',
    defaultMessage: 'Remove the last node type?',
    description:
      'Title of the confirmation that the researcher sees in the stage editor when they untick the only kind of network member still ticked, on a stage that can show more than one kind and that has already been set up.',
  },
  nodeRemoveLastDescription: {
    id: 'protocolBuilder.subjectSection.nodeRemoveLastDescription',
    defaultMessage:
      'This is the only node type that this stage shows. If you remove it, the stage has no node type, and everything else that has been set up on this stage is removed.',
    description:
      'Body of the confirmation that the researcher sees in the stage editor when they untick the only kind of network member still ticked on a stage that can show more than one kind. Everything else set up on the stage, such as its prompts, is lost. A stage is one step of an interview.',
  },
  nodeRemoveLastConfirm: {
    id: 'protocolBuilder.subjectSection.nodeRemoveLastConfirm',
    defaultMessage: 'Remove the last node type',
    description:
      'Button in the confirmation that the researcher sees in the stage editor, which goes ahead with unticking the only kind of network member a stage shows and removes everything else set up on the stage.',
  },
  nodeRemoveBlockedTitle: {
    id: 'protocolBuilder.subjectSection.nodeRemoveBlockedTitle',
    defaultMessage: 'This node type cannot be removed yet',
    description:
      'Title of the message shown to the researcher in the stage editor when they try to remove one of several kinds of network member a stage shows, and a prompt of the stage depends on that kind, so the removal is refused.',
  },
  nodeRemoveBlockedHighlight: {
    id: 'protocolBuilder.subjectSection.nodeRemoveBlockedHighlight',
    defaultMessage:
      '{count, plural, one {Prompt {prompts} highlights} other {Prompts {prompts} highlight}} only this node type. Choose an attribute to highlight for another node type in {count, plural, one {that prompt} other {those prompts}}, or delete {count, plural, one {it} other {them}}, first.',
    description:
      'Shown to the researcher in the stage editor when they try to remove a kind of network member from a stage, and some highlight prompts highlight nodes of that kind only. prompts is a list of prompt numbers, such as "1 and 3"; count is how many there are. To highlight is to mark the people or places a participant taps.',
  },
  nodeRemoveBlockedConnect: {
    id: 'protocolBuilder.subjectSection.nodeRemoveBlockedConnect',
    defaultMessage:
      '{count, plural, one {Prompt {prompts} creates} other {Prompts {prompts} create}} edges that cannot join the node types this stage would still show. Choose another edge type in {count, plural, one {that prompt} other {those prompts}}, or delete {count, plural, one {it} other {them}}, first.',
    description:
      'Shown to the researcher in the stage editor when they try to remove a kind of network member from a stage, and some prompts create a kind of relationship (an edge) that is only allowed to or from that kind of member. The participant creates these edges by drawing them on a Sociogram, or by answering the question of a Dyad Census, Tie Strength Census or One-to-Many Dyad Census. prompts is a list of prompt numbers, such as "1 and 3"; count is how many there are.',
  },
  nodeRemoveBlockedFocal: {
    id: 'protocolBuilder.subjectSection.nodeRemoveBlockedFocal',
    defaultMessage:
      '{count, plural, one {Prompt {prompts} would have} other {Prompts {prompts} would have}} no focal or no listed node types left, or a node type that its edge type cannot connect to any node type at the other end. Change the focal and listed node types in {count, plural, one {that prompt} other {those prompts}}, or delete {count, plural, one {it} other {them}}, first.',
    description:
      'Shown to the researcher in the stage editor of a One-to-Many Dyad Census when they try to remove a kind of network member from the stage, and some prompts depend on that kind. A focal node type is a kind of network member whose members each take a turn as the person or place that the question is about, and a listed node type is a kind whose members the participant selects from a list; each focal and each listed node type needs a node type at the other end that its edge type (a kind of relationship) can connect it to. prompts is a list of prompt numbers, such as "1 and 3"; count is how many there are.',
  },
  edgeTitle: {
    id: 'protocolBuilder.subjectSection.edgeTitle',
    defaultMessage: 'Edge setup',
    description:
      'Heading of the section where a researcher says which kind of relationship this step of the interview is about. An edge is a connection between two members of the network.',
  },
  edgeDescription: {
    id: 'protocolBuilder.subjectSection.edgeDescription',
    defaultMessage: 'Choose the edge type this stage uses.',
    description:
      'Description of the edge-type section. A stage is one step of an interview.',
  },
  edgeFieldLabel: {
    id: 'protocolBuilder.subjectSection.edgeFieldLabel',
    defaultMessage: 'Edge type',
    description:
      'Label of the control choosing which kind of relationship this step of the interview is about. The same words as the section heading, and translated once for each.',
  },
  edgeChangeTitle: {
    id: 'protocolBuilder.subjectSection.edgeChangeTitle',
    defaultMessage: 'Change edge type?',
    description:
      'Title of the confirmation raised when a researcher picks a different kind of relationship for a stage that is already configured for the one it has.',
  },
  edgeChangeDescription: {
    id: 'protocolBuilder.subjectSection.edgeChangeDescription',
    defaultMessage:
      'Everything else on this stage describes the edge type it works with now, and choosing a different type removes all of it.',
    description:
      'Body of the confirmation raised when a researcher picks a different kind of relationship for a stage that is already configured. A stage is one step of an interview.',
  },
  edgeChangeConfirm: {
    id: 'protocolBuilder.subjectSection.edgeChangeConfirm',
    defaultMessage: 'Change the edge type',
    description:
      'Button that goes ahead with changing the kind of relationship a stage works with, throwing away the configuration that described the previous one.',
  },
  edgeFirstChoiceTitle: {
    id: 'protocolBuilder.subjectSection.edgeFirstChoiceTitle',
    defaultMessage: 'Choose the edge type?',
    description:
      'Title of the confirmation raised when a researcher picks the first kind of relationship for a stage that has none yet, but that has already been configured. A stage is one step of an interview.',
  },
  edgeFirstChoiceDescription: {
    id: 'protocolBuilder.subjectSection.edgeFirstChoiceDescription',
    defaultMessage:
      'Everything else on this stage was configured without an edge type, and choosing one removes all of it.',
    description:
      'Body of the confirmation raised when a researcher picks the first kind of relationship for a stage that has none yet, but that has already been configured. A stage is one step of an interview.',
  },
  edgeFirstChoiceConfirm: {
    id: 'protocolBuilder.subjectSection.edgeFirstChoiceConfirm',
    defaultMessage: 'Choose the edge type',
    description:
      'Button that goes ahead with choosing the first kind of relationship a stage works with, throwing away the configuration entered before it.',
  },
});

/**
 * The words each subject uses, whole per subject rather than a noun swapped
 * into a shared frame: "a node" and "an edge" do not differ only in the noun
 * in every language, and this is the one place a researcher is told what the
 * stage is about.
 *
 * Formatted with no values, like every named descriptor a shared section
 * takes: one carrying a placeholder renders the pattern on screen, and nothing
 * in the types can refuse it. See `PromptsSection`'s own note and
 * `sections/__tests__/namedDescriptorProps.test.tsx`, which lands with the
 * form-fields section — the first surface to take a whole set of them. This
 * section's own words come from the table below rather than from a prop, so
 * what would break the rule here is an edit to this package's catalog, which
 * the locale sweep sees.
 */
type SubjectWords = Readonly<{
  sectionKey: SectionKey;
  title: MessageDescriptor;
  description: MessageDescriptor;
  fieldLabel: MessageDescriptor;
  /** Absent where Architect gives the control no hint — the edge type. */
  fieldHint?: MessageDescriptor;
  /** What the researcher is asked before a change that costs them the stage. */
  changeTitle: MessageDescriptor;
  changeDescription: MessageDescriptor;
  changeConfirm: MessageDescriptor;
  /**
   * And what they are asked when the stage has no type yet.
   *
   * The same cost, described truthfully: there is no type the rest of the
   * stage describes, so the sentence about replacing one would be about a
   * change that is not happening.
   */
  firstChoiceTitle: MessageDescriptor;
  firstChoiceDescription: MessageDescriptor;
  firstChoiceConfirm: MessageDescriptor;
}>;

const WORDS: Readonly<Record<SubjectEntity, SubjectWords>> = Object.freeze({
  node: Object.freeze({
    sectionKey: 'node-type',
    title: messages.nodeTitle,
    description: messages.nodeDescription,
    fieldLabel: messages.nodeFieldLabel,
    fieldHint: messages.nodeFieldHint,
    changeTitle: messages.nodeChangeTitle,
    changeDescription: messages.nodeChangeDescription,
    changeConfirm: messages.nodeChangeConfirm,
    firstChoiceTitle: messages.nodeFirstChoiceTitle,
    firstChoiceDescription: messages.nodeFirstChoiceDescription,
    firstChoiceConfirm: messages.nodeFirstChoiceConfirm,
  }),
  edge: Object.freeze({
    sectionKey: 'edge-type',
    title: messages.edgeTitle,
    description: messages.edgeDescription,
    fieldLabel: messages.edgeFieldLabel,
    changeTitle: messages.edgeChangeTitle,
    changeDescription: messages.edgeChangeDescription,
    changeConfirm: messages.edgeChangeConfirm,
    firstChoiceTitle: messages.edgeFirstChoiceTitle,
    firstChoiceDescription: messages.edgeFirstChoiceDescription,
    firstChoiceConfirm: messages.edgeFirstChoiceConfirm,
  }),
});

export type SubjectSectionProps = Readonly<{
  entity: SubjectEntity;
  /**
   * Also offer the stage's own network filter.
   *
   * A separate section rather than a control inside this one: a filter is a
   * question about the whole network that the researcher switches on and off,
   * with rules of its own to lose when they switch it off, and the outline has
   * to be able to say so about it independently of whether a type is chosen.
   */
  filter?: boolean;
  /**
   * Why the subject may not be changed at all, while something outside this
   * stage depends on it. See `EntityTypePickerFieldProps`.
   */
  blockChangeReason?: string;
  /** Shown above the picker: what depends on the subject, when anything does. */
  notice?: ReactNode;
  /**
   * The stage's own description of the section and hint under the picker,
   * saying what the stage does with the type. Without them a node stage says
   * that it creates nodes of the type. Formatted with no values.
   */
  description?: MessageDescriptor;
  hint?: MessageDescriptor;
}>;

/**
 * The question the picker asks before it lets a pick through, or nothing at
 * all when there is nothing to lose.
 *
 * Asked here rather than by the reset, because the reset watches the value and
 * runs once it has already moved: a question asked there would be about a
 * change the researcher can already see, and answering "no" would mean putting
 * the picker back.
 *
 * Whether the stage HAS a type yet decides only which words are used, never
 * whether the question is raised. The reset throws away everything the stage is
 * carrying whichever way the subject moved, so a first choice made over a
 * filter written before any type was picked costs exactly what a change costs;
 * a guard keyed on the value rather than on the loss let that one through in
 * silence. What differs is what is TRUE about the loss, so each case says its
 * own sentence rather than one of them claiming a type is being replaced.
 *
 * A function rather than a value, for the reason `useSubjectChangeDiscards`
 * gives: it reads what the stage is carrying at the moment of the change.
 */
function useSubjectChangeQuestion(
  words: SubjectWords,
  intl: IntlShape,
): () => EntityTypeChangeConfirmation | undefined {
  const discardsConfiguration = useSubjectChangeDiscards();
  const hasAnyValue = useAskStageHasAnyValue();
  return useCallback(() => {
    if (!discardsConfiguration()) return undefined;
    // Asked through the same "holds an answer" the loss itself is judged by,
    // so the two cannot disagree about what the stage is carrying.
    const asked = hasAnyValue(['subject'])
      ? {
          title: words.changeTitle,
          description: words.changeDescription,
          confirmLabel: words.changeConfirm,
        }
      : {
          title: words.firstChoiceTitle,
          description: words.firstChoiceDescription,
          confirmLabel: words.firstChoiceConfirm,
        };
    return {
      title: intl.formatMessage(asked.title),
      description: intl.formatMessage(asked.description),
      confirmLabel: intl.formatMessage(asked.confirmLabel),
    };
  }, [discardsConfiguration, hasAnyValue, intl, words]);
}

/**
 * Which part of the network this stage is about.
 *
 * The stage's `subject` and nothing else. The types come from the editor's own
 * protocol context, so a type a collaborator adds or deletes while the editor
 * is open appears or disappears here without this section doing anything, and
 * a researcher who needs a type the protocol does not have yet can create one
 * without leaving the stage.
 *
 * Changing the subject throws away everything that described the previous
 * type, because a prompt naming its variables means nothing against a
 * different one. See `useResetStageOnSubjectChange`.
 */
export default function SubjectSection({
  entity,
  filter = false,
  blockChangeReason,
  notice,
  description,
  hint,
}: SubjectSectionProps) {
  const intl = useAppIntl();
  const words = WORDS[entity];
  const { identity, storeApi, committedFields } = useStageEditorForm();
  const multiple =
    entity === 'node' && nodeTypeCapabilityOf(identity.type) === 'several';
  useResetStageOnSubjectChange();

  const confirmChange = useSubjectChangeQuestion(words, intl);
  // Asked only when the stage's prompts or presets say something about the
  // type, since that is all removing one of several types costs.
  const confirmRemoval = useCallback(
    (typeId: string) => {
      const answerAt = (key: string) =>
        stageAnswerAt(storeApi.getState(), committedFields, key);
      const removalDescription = promptsNameOneToManyType(
        answerAt('prompts'),
        typeId,
      )
        ? messages.nodeRemoveFocalDescription
        : promptsDescribeNodeType(answerAt('prompts'), typeId)
          ? messages.nodeRemoveDescription
          : presetsDescribeNodeType(answerAt('presets'), typeId)
            ? messages.nodeRemovePresetsDescription
            : undefined;
      return removalDescription === undefined
        ? undefined
        : {
            title: intl.formatMessage(messages.nodeRemoveTitle),
            description: intl.formatMessage(removalDescription),
            confirmLabel: intl.formatMessage(messages.nodeRemoveConfirm),
          };
    },
    [committedFields, intl, storeApi],
  );
  // Unticking the last type resets the stage as a change does, but there is
  // no other type to change to, so it asks in words of its own.
  const discardsConfiguration = useSubjectChangeDiscards();
  const confirmLastRemoval = useCallback(
    () =>
      discardsConfiguration()
        ? {
            title: intl.formatMessage(messages.nodeRemoveLastTitle),
            description: intl.formatMessage(messages.nodeRemoveLastDescription),
            confirmLabel: intl.formatMessage(messages.nodeRemoveLastConfirm),
          }
        : undefined,
    [discardsConfiguration, intl],
  );
  // Refused when a prompt could no longer do its task without the type:
  // pruning would leave a highlight prompt marking nothing, or a prompt that
  // connects nodes with an edge type that joins none of the types left.
  const protocolContext = useProtocolContext();
  const refuseRemoval = useCallback(
    (typeId: string, remaining: readonly string[]) => {
      const needing = promptsNeedingNodeType(
        stageAnswerAt(storeApi.getState(), committedFields, 'prompts'),
        typeId,
        remaining,
        (edgeType, types) =>
          edgeTypeAllowsAnyPair(protocolContext.codebook, edgeType, types),
        identity.type === 'OneToManyDyadCensus'
          ? ({ edgeType, focalTypes, listedTypes, focalRole }) =>
              oneToManyTypesWithoutPartner(
                {
                  codebook: protocolContext.codebook,
                  edgeType,
                  stageNodeTypes: [...focalTypes, ...listedTypes],
                  focalRole,
                },
                { focal: focalTypes, listed: listedTypes },
              )
          : undefined,
      );
      const reasons = [
        [messages.nodeRemoveBlockedHighlight, needing.highlight],
        [messages.nodeRemoveBlockedConnect, needing.connect],
        [messages.nodeRemoveBlockedFocal, needing.focal],
      ] as const;
      const sentences = reasons.flatMap(([message, positions]) =>
        positions.length === 0
          ? []
          : [
              intl.formatMessage(message, {
                count: positions.length,
                prompts: intl.formatList(positions.map(String), {
                  type: 'conjunction',
                }),
              }),
            ],
      );
      return sentences.length === 0
        ? undefined
        : {
            title: intl.formatMessage(messages.nodeRemoveBlockedTitle),
            description: sentences.join(' '),
          };
    },
    [committedFields, identity.type, intl, protocolContext, storeApi],
  );
  const fieldHint =
    hint ??
    (!multiple
      ? words.fieldHint
      : identity.type === 'Narrative'
        ? messages.narrativeNodesFieldHint
        : messages.nodesFieldHint);

  return (
    <>
      <BuilderSection
        sectionKey={words.sectionKey}
        title={intl.formatMessage(words.title)}
        description={intl.formatMessage(
          description ??
            (multiple ? messages.nodesDescription : words.description),
        )}
      >
        {notice}
        <Field<typeof EntitySubjectPickerField>
          name="subject"
          component={EntitySubjectPickerField}
          entityType={entity}
          confirmChange={confirmChange}
          {...(multiple
            ? { multiple, confirmRemoval, confirmLastRemoval, refuseRemoval }
            : {})}
          {...(blockChangeReason === undefined ? {} : { blockChangeReason })}
          label={intl.formatMessage(
            multiple ? messages.nodesFieldLabel : words.fieldLabel,
          )}
          hint={fieldHint && intl.formatMessage(fieldHint)}
          required={REQUIRED}
        />
      </BuilderSection>
      {filter && <NetworkFilterSection />}
    </>
  );
}
