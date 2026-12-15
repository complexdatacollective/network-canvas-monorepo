import { Lock, Plus, Trash2 } from 'lucide-react';
import {
  createElement,
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  defineMessages,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { IconButton, Button } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  EnclosingHeadingLevel,
  headingTagBelow,
  useEnclosingHeadingLevel,
} from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  canonicalize,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  createOptionId,
  type LocalizedString,
  type VariableType,
  VariableTypes,
} from '@codaco/protocol-validation';
import { normalizeCodebookName, toCanonicalText } from '@codaco/shared-consts';

import { LocalizedOptionLabelField } from '../../fields/LocalizedStringField.tsx';
import { optionLabelIssues } from '../../form/arrayFields/cellRules.ts';
import { useEditedCells } from '../../form/arrayFields/useEditedCells.ts';
import { focusFirstInvalidControl } from '../../form/focusFirstInvalidControl.ts';
import { asLocalizedString } from '../../localization/localizedText.ts';
import {
  useLocalizedText,
  useProtocolLocalization,
} from '../../localization/ProtocolLocalization.tsx';
import type { ProtocolBuilderProtocolContext } from '../../protocol-context.ts';
import {
  validationSectionMessages,
  variableParametersMessages,
  variableValuesMessages,
} from '../codebookMessages.ts';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';
import {
  documentWithCreatedVariable,
  documentWithUpdatedVariable,
  draftRefusalMessage,
  DuplicateVariableNameError,
  InvalidCodebookDraftError,
  type CodebookDraftIssue,
  type CodebookSubject,
  type CodebookVariableDraft,
} from '../editing.ts';
import type {
  OptionRowChoiceValue,
  OptionSeed,
  VariableEditorHostOptions,
} from '../optionRowChoice.ts';
import { DateBoundRows } from '../validation/VariableValidationEditor.tsx';
import {
  type BooleanAnswer,
  type BooleanAnswerIssues,
  hasBooleanAnswerIssues,
  heldBooleanAnswersReason,
  optionsForShape,
  optionsShapeFor,
  type OptionsShape,
  readBooleanAnswers,
  readHeldBooleanAnswers,
  validateBooleanAnswers,
} from '../variableOptions.ts';
import {
  DEFAULT_DATE_RESOLUTION,
  dateResolutionOf,
  hasParameterIssues,
  parametersForShape,
  parameterShapeFor,
  parametersWith,
  PARAMETERS_BLOCK,
  readParameters,
  validateParameters,
  type ParameterShape,
} from '../variableParameters.ts';
import { stageManagedOptionsNote } from '../variableRoles.ts';
import { VARIABLE_TYPE_OPTIONS } from '../variableTypeLabels.ts';
import { rulesSurvivingTypeChange } from '../variableValidation.ts';
import type { CodebookWriteOutcome } from '../writes.ts';
import VariableBooleanAnswerFields from './VariableBooleanAnswerFields.tsx';
import VariableParameterFields from './VariableParameterFields.tsx';

const messages = defineMessages({
  createTitle: {
    id: 'protocolBuilder.codebookVariable.createTitle',
    defaultMessage: 'Create attribute',
    description:
      'Heading of the editor while a new attribute (a codebook variable) is being added to an entity.',
  },
  editTitle: {
    id: 'protocolBuilder.codebookVariable.editTitle',
    defaultMessage: 'Edit attribute',
    description:
      'Heading of the editor while an existing attribute (a codebook variable) is being changed.',
  },
  description: {
    id: 'protocolBuilder.codebookVariable.description',
    defaultMessage:
      'Define the attribute name, data type, and any available values.',
    description:
      'Sentence under the editor heading saying what the researcher decides here. Available values are the options a participant may choose from.',
  },
  failureTitle: {
    id: 'protocolBuilder.codebookVariable.failureTitle',
    defaultMessage: 'Attribute not saved',
    description:
      'Heading of the alert shown when saving an attribute (a codebook variable) was refused. The reason follows underneath.',
  },
  nameLabel: {
    id: 'protocolBuilder.codebookVariable.nameLabel',
    defaultMessage: 'Attribute name',
    description:
      'Label of the field holding the researcher’s own name for this attribute (a codebook variable).',
  },
  nameHint: {
    id: 'protocolBuilder.codebookVariable.nameHint',
    defaultMessage:
      'This name is used when referring to the attribute and in exported data.',
    description:
      'Guidance under the attribute name field. Exported data is the file a researcher analyses after the interviews.',
  },
  typeLabel: {
    id: 'protocolBuilder.codebookVariable.typeLabel',
    defaultMessage: 'Attribute type',
    description:
      'Label of the field choosing what kind of answer this attribute records.',
  },
  typePlaceholder: {
    id: 'protocolBuilder.codebookVariable.typePlaceholder',
    defaultMessage: 'Select an attribute type',
    description:
      'Placeholder shown in the attribute type field before a choice is made.',
  },
  typeChangedElsewhere: {
    id: 'protocolBuilder.codebookVariable.typeChangedElsewhere',
    defaultMessage:
      'The attribute type changed elsewhere. Close and reopen this editor before saving.',
    description:
      'Refusal shown under the attribute type field when someone else changed the type while this editor was open, which the draft in front of the researcher no longer matches.',
  },
  heldAnswersLegend: {
    id: 'protocolBuilder.codebookVariable.heldAnswersLegend',
    defaultMessage: 'The answers this attribute offers',
    description:
      'Heading over the read-only list of answers a yes/no attribute puts in front of a participant. Shown in place of the two answer fields when the attribute holds some other number of answers.',
  },
  heldAnswersCaption: {
    id: 'protocolBuilder.codebookVariable.heldAnswersCaption',
    defaultMessage:
      'A boolean attribute is written here as two answers, and this one offers a different number of them. They are shown as they are, and saving leaves them unchanged.',
    description:
      'Caption over the read-only list of answers a boolean (yes/no) attribute offers, shown when the attribute holds some number of answers other than the two this editor writes. It says that saving the attribute does not alter them.',
  },
  heldAnswerValuesCaption: {
    id: 'protocolBuilder.codebookVariable.heldAnswerValuesCaption',
    defaultMessage:
      'A boolean attribute is written here as two answers, one recording “true” and the other “false”. This one’s answers record something else, so they are shown as they are, and saving leaves them unchanged.',
    description:
      'Caption over the read-only list of answers a boolean (yes/no) attribute offers, shown when the attribute holds two answers that do not record one “true” and one “false” — both recording the same one, for instance. It says that saving the attribute does not alter them. “true” and “false” are the literal values the protocol stores and stay as they are.',
  },
  optionValueField: {
    id: 'protocolBuilder.codebookVariable.optionValueField',
    defaultMessage: 'Option {index} value',
    description:
      'Label of the field holding what the export records for one allowed answer. index is that answer’s position in the list, counting from one, and is passed as text because the researcher reads it as this row’s name.',
  },
  createSubmit: {
    id: 'protocolBuilder.codebookVariable.createSubmit',
    defaultMessage: 'Create attribute',
    description:
      'Button that saves a newly added attribute (a codebook variable).',
  },
  saveSubmit: {
    id: 'protocolBuilder.codebookVariable.saveSubmit',
    defaultMessage: 'Save attribute',
    description:
      'Button that saves the changes to an existing attribute (a codebook variable).',
  },
  lockedOptionsCaption: {
    id: 'protocolBuilder.codebookVariable.lockedOptionsCaption',
    defaultMessage:
      'These options are automatically configured by the interface and cannot be modified.',
    description:
      'Caption over the read-only list of allowed answers for an attribute whose answers one kind of interview step owns. An interface is one kind of interview step.',
  },
  lockedOptionLabelHeader: {
    id: 'protocolBuilder.codebookVariable.lockedOptionLabelHeader',
    defaultMessage: 'Label',
    description:
      'Column heading over what a participant reads for each allowed answer, in the read-only list of answers an interview step owns.',
  },
  lockedOptionValueHeader: {
    id: 'protocolBuilder.codebookVariable.lockedOptionValueHeader',
    defaultMessage: 'Value',
    description:
      'Column heading over what the export records for each allowed answer, in the read-only list of answers an interview step owns.',
  },
});

/** The title of a dialog this editor is hosted in while it creates. */
export const createVariableTitle = messages.createTitle;

const VARIABLE_EDITOR_PROPERTIES = ['name', 'type'] as const;

/**
 * What the answers surface REPLACES, which is `options` whatever it renders.
 *
 * Listed the way `parameters` is, and for the same reason: the document builder
 * lays the draft OVER the prior variable, so a key the draft no longer carries
 * would survive being taken away. Unconditional, though, where the parameters
 * block is not — "this attribute offers no list at all" is one of the answers
 * `optionsShapeFor` gives, and it is the answer for the control that cannot
 * show one. A boolean collected with a `Toggle` is the case that matters: its
 * variable schema has no `options` key, so a pair left behind by the control
 * that showed them is a variable the codebook refuses outright.
 */
const OPTIONS_OWNED_PROPERTIES = ['options'] as const;

/**
 * Properties a type change invalidates, which are therefore replaced whole
 * rather than carried over. Only rendered when something else brings them into
 * this editor's hands: `parameters` are rendered whenever the chosen control
 * takes any (see `PARAMETER_OWNED_PROPERTIES`), and validation rules belong to
 * the separate variable-validation surface.
 */
const TYPE_OWNED_PROPERTIES = [
  'component',
  'parameters',
  'validation',
  'encrypted',
] as const;

/**
 * What the parameters surface REPLACES when it is rendered.
 *
 * Only `parameters`, and only because a block can be emptied: every setting
 * cleared is an attribute that carries no `parameters` key at all, and the
 * document builder lays the draft OVER the prior variable — so a key the draft
 * no longer has would otherwise survive being deleted.
 *
 * `component` is not listed because it does not need to be: the surface
 * renders only for a control that takes settings, so the draft always names
 * one and always writes it. It is written, though — see
 * `draftOwnedByVariableEditor`. A host opens this editor on the control the
 * researcher has just chosen, which may not be the one the codebook still
 * records, and settings authored for the new control written beside the old
 * control's name are a variable the schema refuses outright (the two datetime
 * schemas are strict, and each admits only its own keys).
 */
const PARAMETER_OWNED_PROPERTIES = ['parameters'] as const;

type EditableOption = Readonly<{
  /**
   * The option's own id, by which text chooses a version for it. Every row
   * the editor adds has one; it is absent only from a stored option written
   * before options had ids, which the codebook's check then names.
   */
  id?: string;
  /** Absent until the option has words in at least one language. */
  label?: LocalizedString;
  value: string | number;
}>;

type VariableEditorCommonProps = Readonly<{
  /**
   * A stable identity for this opening of the editor. The host must change it
   * for every open, even when a closing animation has not finished; the keyed
   * inner editor then starts a fresh draft synchronously.
   */
  openId: string | number;
  subject: CodebookSubject;
  authoritativeDocument: Readonly<SectionDoc>;
  variableId: string;
  initialDraft: CodebookVariableDraft;
  /**
   * Writes the section, and answers with what became of it.
   *
   * A refusal already written for the researcher — one naming the rule and the
   * values that cannot both hold — is shown as it arrived rather than replaced
   * by this package's copy for a save that did not happen.
   *
   * `ownedProperties` names the attribute's properties this submit set, for a
   * caller that lays the result back over the section as the host holds it
   * (`documentWithRebasedVariable`): the rest of the attribute belongs to the
   * other surfaces over the same record. Absent from a create, which authors
   * the whole attribute.
   */
  onSubmitDocument(
    document: SectionDoc,
    ownedProperties?: readonly string[],
  ): Promise<CodebookWriteOutcome>;
  /**
   * Receives the stable record id after the save is accepted, and the
   * researcher-facing name it was written under, with the choice made on each
   * saved option's row when the host asked for one (`optionRowChoice`).
   *
   * The NAME as well as the id, because a caller that can no longer use what
   * was created has to say where it went, and the id is a record key the
   * researcher has never seen. Read off the draft this editor submitted rather
   * than out of the codebook afterwards: what a caller is told is what it
   * asked the host to write.
   */
  onComplete(
    variableId: string,
    variableName: string,
    optionRowChoices?: readonly OptionRowChoiceValue[],
  ): void;
  onDraftChange?(draft: CodebookVariableDraft): void;
  allowedVariableTypes?: readonly VariableType[];
  lockedOptions?: readonly OptionSeed[] | null;
  /**
   * The stages that manage this attribute's options, by label, when the editor
   * is opened from anywhere but a stage that does (see
   * `useStageManagedOptionsLock`, which a host asks).
   *
   * The options are then shown read-only under a note naming those stages, and
   * a save leaves them alone: they are the stage's to change, because it
   * decides what each one means. Absent or empty, the options edit as usual.
   */
  managedByStages?: readonly string[] | null;
  readOnly?: boolean;
  title?: string;
  /**
   * Where this editor is mounted, which decides the chrome around it.
   *
   * `page` writes its own heading and puts its submit at the end of its own
   * form, which is what a host that gives it a whole screen needs. `dialog`
   * writes no heading — the dialog's title is already above it, and a second
   * one saying the same thing is what Josh's D2 is about — and hands its
   * actions to {@link footerSlot} so they sit in the dialog's fixed footer
   * with a Cancel beside them, as every other dialog in the package does.
   */
  chrome?: 'page' | 'dialog';
  /**
   * Where a dialog host wants this editor's actions rendered.
   *
   * A slot rather than a rendered footer the host assembles, because what the
   * buttons say and whether they may be pressed is this editor's own state: a
   * save in flight, a draft that changes nothing, an attribute the codebook no
   * longer holds. A host that reassembled them would be keeping a copy of all
   * three.
   */
  footerSlot?: HTMLElement | null;
  /** What Cancel does, for a dialog host. */
  onCancel?: () => void;
}> &
  VariableEditorHostOptions;

export type VariableEditorProps =
  | (VariableEditorCommonProps &
      Readonly<{
        mode: 'create';
        protocolContext: ProtocolBuilderProtocolContext;
      }>)
  | (VariableEditorCommonProps &
      Readonly<{
        mode: 'update';
        protocolContext?: never;
        /**
         * The codebook's layouts, which a node attribute may not be named
         * like or share an export column with. `undefined` where the
         * codebook has none.
         */
        layouts: ProtocolBuilderProtocolContext['codebook']['layouts'];
      }>);

type VariableEditorInstanceProps = VariableEditorProps extends infer TProps
  ? TProps extends VariableEditorProps
    ? Omit<TProps, 'openId'>
    : never
  : never;

/**
 * Host-neutral editor for a codebook variable's identity, type, options and
 * the settings its input control takes.
 *
 * Validation rules deliberately belong to the separate variable-validation
 * surface; any unrendered draft properties are preserved and validated by the
 * document builder rather than silently normalised here.
 *
 * Which of the optional blocks appears is decided by the attribute rather than
 * by the host: a list of values for an attribute whose answer is chosen from
 * one, the two named answers for a boolean the participant chooses between,
 * and control settings for a control that takes any. Never more than one of
 * them at a time — a categorical attribute's control takes no settings, and a
 * date or a scale is not chosen from a list.
 */
export default function VariableEditor(props: VariableEditorProps) {
  const { openId, ...instanceProps } = props;
  return <VariableEditorInstance key={openId} {...instanceProps} />;
}

function VariableEditorInstance(props: VariableEditorInstanceProps) {
  const localization = useProtocolLocalization();
  const {
    subject,
    authoritativeDocument,
    variableId,
    initialDraft,
    onSubmitDocument,
    onComplete,
    onDraftChange,
    allowedVariableTypes,
    lockedOptions = null,
    managedByStages = null,
    readOnly = false,
    chrome = 'page',
    footerSlot = null,
    onCancel,
    typeFixed = false,
    optionRowChoice,
  } = props;
  const intl = useAppIntl();
  const title =
    props.title ??
    intl.formatMessage(
      props.mode === 'create' ? messages.createTitle : messages.editTitle,
    );
  // This component is remounted by openId. Changing seeds within one open
  // must not overwrite edits already in progress.
  const [seededDraft] = useState(() =>
    draftWithSeededResolution(
      draftWithLockedOptions(initialDraft, lockedOptions),
    ),
  );
  const [initialAuthoritativeType] = useState(() =>
    props.mode === 'update'
      ? variableTypeFrom(
          variableFromDocument(authoritativeDocument, variableId)?.type,
        )
      : null,
  );
  const [draft, setDraft] = useState<CodebookVariableDraft>(seededDraft);
  const [issues, setIssues] = useState<readonly CodebookDraftIssue[]>([]);
  // A record rather than the sentence, so a second refusal saying the same
  // thing is still a new failure for the effect below to move focus to.
  const [failure, setFailure] =
    useState<Readonly<{ message: string; held: boolean }>>();
  const [busy, setBusy] = useState(false);
  const { hasEdited, markEdited } = useEditedCells();
  const failureRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const optionKeySequence = useRef(0);
  // The rows the editor opens with, and the host's choice on each of them: one
  // reading, so a key and the choice filed under it cannot come from two.
  const [openedRows] = useState(() => {
    const openedOptions = readEditableOptions(seededDraft.options);
    // Numbered by position: the prefix keeps these apart from the keys
    // `optionKeySequence` issues to later rows.
    const keys = openedOptions.map(
      (_option, index) => `initial-option-${index}`,
    );
    const choices: Record<string, string> = {};
    if (optionRowChoice !== undefined) {
      openedOptions.forEach((option, index) => {
        const key = keys[index];
        if (key !== undefined)
          choices[key] = optionRowChoice.initialValue(option);
      });
    }
    return { keys, choices };
  });
  const [optionKeys, setOptionKeys] = useState(openedRows.keys);
  const [rowChoices, setRowChoices] = useState<
    Readonly<Record<string, string>>
  >(openedRows.choices);
  const options = readEditableOptions(draft.options);
  const selectedType = variableTypeFrom(draft.type);
  const currentAuthoritativeVariable =
    props.mode === 'update'
      ? variableFromDocument(authoritativeDocument, variableId)
      : null;
  const authoritativeType = variableTypeFrom(
    currentAuthoritativeVariable?.type,
  );
  const authoritativeTypeConflict =
    props.mode === 'update' && authoritativeType !== initialAuthoritativeType;
  const typeChanged =
    props.mode === 'update' && selectedType !== authoritativeType;
  // Which settings the chosen control takes — the whole of what decides
  // whether this editor renders and writes a `parameters` block at all.
  const parameterShape = parameterShapeFor(draft.type, draft.component);
  // Which list of answers this attribute holds, on the same terms.
  const optionsShape = optionsShapeFor(draft.type, draft.component);
  // Whether a stage manages the options, which makes them its to write and
  // not this editor's: they are shown, and a save leaves them as they are.
  const stageManaged = managedByStages !== null && managedByStages.length > 0;
  const replaceProperties = variableEditorReplaceProperties(
    typeChanged,
    parameterShape,
    stageManaged,
  );
  const submittedDraft =
    props.mode === 'create'
      ? draftWithOwnedBlocks(
          draft,
          seededDraft.options,
          parameterShape,
          optionsShape,
        )
      : withoutStageManagedOptions(
          draftOwnedByVariableEditor(
            draft,
            seededDraft.options,
            lockedOptions !== null,
            typeChanged,
            parameterShape,
            optionsShape,
          ),
          stageManaged,
        );
  const hasOptions = optionsShape === 'choice';
  // Whether the two-answer fieldset is the right editor for what this
  // attribute holds, or whether its answers are a list to be shown and left
  // alone — and if so, why, because the researcher is told which it is. See
  // `heldBooleanAnswersReason`.
  const heldAnswersReason = heldBooleanAnswersReason(draft.options);
  const booleanAnswersEditable = heldAnswersReason === null;
  const booleanAnswers = readBooleanAnswers(draft.options);
  const heldBooleanAnswers = readHeldBooleanAnswers(draft.options);
  const optionsLocked =
    lockedOptions !== null || draft.readOnly === true || stageManaged;
  const interactionDisabled = readOnly || busy;
  const rowChoice =
    optionRowChoice !== undefined && hasOptions && !optionsLocked
      ? optionRowChoice
      : undefined;
  const choiceOnRow = (index: number): string =>
    rowChoices[optionKeys[index] ?? ''] ?? rowChoice?.addedValue ?? '';
  // What the host is handed on save: one entry per option as it will be
  // written, so a removed option is not in it and an added one is.
  const savedRowChoices: readonly OptionRowChoiceValue[] | undefined =
    rowChoice === undefined
      ? undefined
      : options.map((option, index) => ({
          value: option.value,
          choice: choiceOnRow(index),
        }));
  // A choice changed with the options left as they were is still a change:
  // the codebook is not written, but the host is handed the choices.
  const rowChoicesChanged =
    savedRowChoices !== undefined &&
    canonicalize(savedRowChoices) !==
      canonicalize(
        readEditableOptions(seededDraft.options).map((option, index) => ({
          value: option.value,
          choice: openedRows.choices[openedRows.keys[index] ?? ''] ?? '',
        })),
      );
  const unchangedUpdate =
    props.mode === 'update' &&
    currentAuthoritativeVariable !== null &&
    updateLeavesVariableUnchanged(
      currentAuthoritativeVariable,
      submittedDraft,
      replaceProperties,
    );
  const statusId = useId();
  // Named so a submit painted in the dialog's footer still submits this form:
  // a portal keeps the React tree, and the browser's own submit follows the
  // DOM, where the button is a sibling of the dialog rather than a descendant
  // of the form.
  const formId = `${statusId}-form`;
  // The editor writes a title of its own, so it owns a rung of the outline and
  // has to say which one. Opened from a dialog it is the dialog's title that
  // is above it; opened as a page of its own there is nothing above it, and
  // `h3` is the level this title has always carried. Either way the alerts and
  // sections below count from HERE, which is what stops an alert the editor
  // raises reading as a peer of the editor's own title.
  const enclosingHeadingLevel = useEnclosingHeadingLevel();
  const headingTag =
    enclosingHeadingLevel === null
      ? 'h3'
      : headingTagBelow(enclosingHeadingLevel);

  useEffect(() => {
    setOptionKeys((current) => {
      if (current.length === options.length) return current;
      if (current.length > options.length)
        return current.slice(0, options.length);
      return [
        ...current,
        ...Array.from(
          { length: options.length - current.length },
          () => `synced-option-${optionKeySequence.current++}`,
        ),
      ];
    });
  }, [options.length]);

  // A refused save takes the researcher to the first field it marked, and to
  // the alert only when no field carries the refusal. Issues are cleared by
  // the next edit and set by nothing but a submit, so a non-empty list is
  // always a refusal that has just happened.
  useEffect(() => {
    if (failure === undefined) return;
    if (!focusFirstInvalidControl(formRef.current)) {
      failureRef.current?.focus();
    }
  }, [failure]);

  useEffect(() => {
    if (issues.length > 0) focusFirstInvalidControl(formRef.current);
  }, [issues]);

  const typeOptions = useMemo(() => {
    const allowed = new Set(
      allowedVariableTypes ?? VARIABLE_TYPE_OPTIONS.map(({ value }) => value),
    );
    if (selectedType !== null) allowed.add(selectedType);
    return VARIABLE_TYPE_OPTIONS.filter(({ value }) => allowed.has(value)).map(
      ({ label, value }) => ({ label: intl.formatMessage(label), value }),
    );
  }, [allowedVariableTypes, intl, selectedType]);

  const replaceDraft = useCallback(
    (nextDraft: CodebookVariableDraft) => {
      setIssues([]);
      setDraft(nextDraft);
      onDraftChange?.(nextDraft);
    },
    [onDraftChange],
  );

  const replaceProperty = useCallback(
    (property: string, value: unknown) => {
      replaceDraft({ ...draft, [property]: value });
    },
    [replaceDraft, draft],
  );

  const replaceOptions = useCallback(
    (nextOptions: readonly EditableOption[]) => {
      replaceProperty(
        'options',
        nextOptions.map((option) => ({ ...option })),
      );
    },
    [replaceProperty],
  );

  const replaceAnswer = (index: number, answer: BooleanAnswer) => {
    replaceProperty(
      'options',
      booleanAnswers.map((held, heldIndex) =>
        heldIndex === index ? answer : held,
      ),
    );
  };

  const replaceParameter = (key: string, value: unknown) => {
    if (parameterShape === null) return;
    replaceProperty(
      'parameters',
      parametersWith(parameterShape, draft.parameters, key, value),
    );
  };

  const handleTypeChange = (value: string | number | undefined) => {
    const nextType = variableTypeFrom(value);
    if (nextType === null) return;
    replaceDraft(draftForType(draft, nextType));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Stops at this form: a `Dialog` portals out of the DOM but stays a React
    // descendant, so React would otherwise hand this submit to the form the
    // editor was opened from — a prompt row, or the stage itself — and save
    // that instead. `preventDefault` alone only stops the browser's own
    // navigation, which is not what propagates here.
    event.stopPropagation();
    if (interactionDisabled) return;
    if (authoritativeTypeConflict) {
      // Encoded rather than formatted, like every other issue held here: it
      // stands until the next submission, and `FieldErrors` decodes it where
      // it renders it, so it follows a change of language while it waits.
      setIssues([
        {
          path: ['type'],
          message: createMessageError(messages.typeChangedElsewhere),
        },
      ]);
      return;
    }
    if (unchangedUpdate) {
      // Nothing for the codebook, but the host's own choices moved: handed
      // over as a save would hand them, with no write in between.
      if (rowChoicesChanged) {
        onComplete(
          variableId,
          typeof submittedDraft.name === 'string' ? submittedDraft.name : '',
          // Only for a host that asked: every other host is called as it
          // always was.
          ...(savedRowChoices === undefined ? [] : [savedRowChoices]),
        );
      }
      return;
    }
    // Judged here for the reason the parameters are: said on the answer it is
    // about, before the protocol's own validation refuses the pair.
    if (optionsShape === 'boolean') {
      const answerIssues = validateBooleanAnswers(draft.options, localization);
      if (hasBooleanAnswerIssues(answerIssues)) {
        setIssues(
          Object.entries(answerIssues).flatMap(([index, refusals]) =>
            refusals.map((message) => ({
              path: ['options', Number(index)],
              message,
            })),
          ),
        );
        return;
      }
    }
    // Judged here rather than left to the document builder: the builder parses
    // the whole variable and answers against a path, which cannot say WHICH of
    // two dates is the one the schema will not take. The same schemas run
    // either way — this one just knows which control asked.
    if (parameterShape !== null) {
      const parameterIssues = validateParameters(
        parameterShape,
        draft.parameters,
      );
      if (hasParameterIssues(parameterIssues)) {
        setIssues(
          Object.entries(parameterIssues).flatMap(([key, refusals]) =>
            refusals.map((message) => ({
              path:
                key === PARAMETERS_BLOCK ? ['parameters'] : ['parameters', key],
              message,
            })),
          ),
        );
        return;
      }
    }
    setIssues([]);
    setFailure(undefined);

    let document: SectionDoc;
    try {
      document =
        props.mode === 'create'
          ? documentWithCreatedVariable({
              subject,
              authoritativeDocument,
              variableId,
              protocolContext: props.protocolContext,
              layouts: props.protocolContext.codebook.layouts,
              draft: submittedDraft,
              localization,
            })
          : documentWithUpdatedVariable({
              subject,
              authoritativeDocument,
              variableId,
              layouts: props.layouts,
              draft: submittedDraft,
              replaceProperties,
              localization,
            });
    } catch (error: unknown) {
      // The one refused save the researcher fixes in a FIELD rather than by
      // reading the alert. The message is already encoded — `editing.ts` writes
      // it that way so it can be decoded where it is rendered — and the alert
      // shows it too, at the top of a form they may have scrolled past.
      if (error instanceof DuplicateVariableNameError) {
        setIssues([{ path: ['name'], message: error.message }]);
        setFailure({ message: error.message, held: false });
        return;
      }
      if (error instanceof InvalidCodebookDraftError) {
        setIssues(error.issues);
        setFailure({ message: draftRefusalMessage(error), held: false });
        return;
      }
      setFailure({
        message: codebookRefusalMessage({ kind: 'unexplained' }),
        held: false,
      });
      return;
    }

    setBusy(true);
    try {
      const outcome = await onSubmitDocument(
        document,
        // What `documentWithUpdatedVariable` was just asked to write: the
        // properties the draft carries, and the ones it clears. A create
        // authors the whole attribute and so owns all of it.
        props.mode === 'create'
          ? undefined
          : [
              ...new Set([
                ...replaceProperties,
                ...Object.keys(submittedDraft),
              ]),
            ],
      );
      if (outcome.status === 'applied') {
        onComplete(
          variableId,
          typeof submittedDraft.name === 'string'
            ? normalizeCodebookName(submittedDraft.name)
            : '',
          // Only for a host that asked: every other host is called as it
          // always was.
          ...(savedRowChoices === undefined ? [] : [savedRowChoices]),
        );
        return;
      }
      setFailure({
        message: outcome.message,
        held: outcome.refusal.kind === 'held',
      });
    } catch {
      setFailure({
        message: codebookRefusalMessage({ kind: 'unexplained' }),
        held: false,
      });
    } finally {
      setBusy(false);
    }
  };

  // An option cell complains once the researcher has changed it, the way one
  // in the inline list does — keyed by the row's own managed key rather than by
  // its position, so deleting a row above does not move an edit onto another
  // row's cell.
  const labelCell = (index: number) => `${optionKeys[index] ?? index}-label`;

  const nameErrors = messagesAt(issues, 'name');
  const typeErrors = messagesAt(issues, 'type');
  const optionErrors = messagesAt(issues, 'options');
  const answerIssues = booleanAnswerMessages(issues);
  const parameterIssues = parameterMessages(issues);
  const blockParameterErrors = parameterIssues[PARAMETERS_BLOCK] ?? [];
  const contradictions = contradictionMessages(issues);
  // A contradiction REPLACES the refusal rather than joining it: it names the
  // rule and the values that cannot both hold, where the package's own copy for
  // a save that did not happen would tell the researcher to wait and try a save
  // that cannot succeed until they change something.
  const refusals =
    contradictions.length > 0
      ? contradictions
      : failure === undefined
        ? []
        : [failure.message];
  // A section somebody else is holding is not a fault: the change is fine and
  // lands once they are finished, so it is said in the register of a notice
  // rather than of an error. A contradiction is the researcher's to resolve.
  const refusalIsANotice =
    contradictions.length === 0 && failure?.held === true;

  const inDialog = chrome === 'dialog';
  // What the actions read, and whether they may be pressed. Assembled here
  // whichever chrome renders them: it is this editor's own state, and a host
  // that rebuilt the buttons would be keeping a second copy of it.
  const actions = (
    <>
      {inDialog && onCancel !== undefined && (
        <Button
          type="button"
          color="default"
          disabled={busy}
          onClick={onCancel}
        >
          {intl.formatMessage(commonMessages.cancel)}
        </Button>
      )}
      <Button
        type="submit"
        form={formId}
        color="primary"
        disabled={
          interactionDisabled || (unchangedUpdate && !rowChoicesChanged)
        }
        aria-busy={busy}
      >
        {intl.formatMessage(
          props.mode === 'create' ? messages.createSubmit : messages.saveSubmit,
        )}
      </Button>
    </>
  );

  return (
    <Surface
      // Inside a dialog there is no region to name and no heading to name it
      // with: the dialog's own title is above this, and `DialogContent` has
      // already opened a heading level for what follows.
      {...(inDialog ? {} : { as: 'section' as const })}
      noContainer
      spacing="md"
      shadow={inDialog ? 'none' : 'sm'}
      className="w-full overflow-visible!"
      {...(inDialog ? {} : { 'aria-labelledby': `${statusId}-title` })}
    >
      {!inDialog && (
        <>
          <Heading
            id={`${statusId}-title`}
            level="h3"
            margin="none"
            // The element only — `level` still carries the type treatment.
            {...(headingTag === 'h3'
              ? {}
              : { render: createElement(headingTag) })}
          >
            {title}
          </Heading>
          <Paragraph emphasis="muted" className="mt-2">
            {intl.formatMessage(messages.description)}
          </Paragraph>
        </>
      )}

      <EnclosingHeadingLevel
        level={inDialog ? (enclosingHeadingLevel ?? 'h2') : headingTag}
      >
        {refusals.length > 0 && (
          <Alert
            ref={failureRef}
            tabIndex={-1}
            variant={refusalIsANotice ? 'warning' : 'destructive'}
            className="focusable"
          >
            <AlertTitle>{intl.formatMessage(messages.failureTitle)}</AlertTitle>
            <AlertDescription>
              {/* Decoded here, not where it was raised: a refusal stands until
                  the next save, so it follows a change of language while it
                  waits. One already written for a researcher is not ours to
                  decode and passes through. */}
              {refusals.length === 1 ? (
                (formatMessageError(refusals[0] ?? '', intl) ?? refusals[0])
              ) : (
                <ul className="list-disc ps-5">
                  {refusals.map((message) => (
                    <li key={message}>
                      {formatMessageError(message, intl) ?? message}
                    </li>
                  ))}
                </ul>
              )}
            </AlertDescription>
          </Alert>
        )}
        {busy && (
          <output aria-live="polite" className="sr-only" lang="en">
            Saving attribute.
          </output>
        )}

        <form
          ref={formRef}
          id={formId}
          className="mt-8"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <UnconnectedField
            name="variable-name"
            label={intl.formatMessage(messages.nameLabel)}
            hint={intl.formatMessage(messages.nameHint)}
            component={InputField}
            value={typeof draft.name === 'string' ? draft.name : ''}
            onChange={(value) => replaceProperty('name', value ?? '')}
            autoFocus={!readOnly}
            required
            readOnly={interactionDisabled}
            aria-invalid={nameErrors.length > 0 || undefined}
            errors={nameErrors}
            showErrors={nameErrors.length > 0}
          />
          {typeFixed ? (
            // Shown rather than offered: the host's attribute can only be
            // this type, and a list with one entry in it reads as a choice.
            <UnconnectedField
              name="variable-type"
              label={intl.formatMessage(messages.typeLabel)}
              component={InputField}
              value={
                typeOptions.find(({ value }) => value === selectedType)
                  ?.label ?? ''
              }
              readOnly
              aria-invalid={typeErrors.length > 0 || undefined}
              errors={typeErrors}
              showErrors={typeErrors.length > 0}
            />
          ) : (
            <UnconnectedField
              name="variable-type"
              label={intl.formatMessage(messages.typeLabel)}
              component={NativeSelectField}
              placeholder={intl.formatMessage(messages.typePlaceholder)}
              options={typeOptions}
              value={selectedType ?? ''}
              onChange={handleTypeChange}
              required
              readOnly={interactionDisabled || optionsLocked}
              aria-invalid={typeErrors.length > 0 || undefined}
              errors={typeErrors}
              showErrors={typeErrors.length > 0}
            />
          )}

          {hasOptions && (
            <fieldset
              className="mb-8 min-w-0"
              aria-invalid={optionErrors.length > 0 || undefined}
              aria-describedby={
                optionErrors.length > 0
                  ? `${statusId}-option-errors`
                  : undefined
              }
            >
              <legend className="font-heading mb-2 font-bold">
                {intl.formatMessage(variableValuesMessages.optionsLegend)}{' '}
                <span className="text-destructive-ink">*</span>
              </legend>
              <p className="text-muted mb-4 text-sm">
                {intl.formatMessage(variableValuesMessages.optionsHint)}
              </p>
              {optionsLocked ? (
                <LockedOptions
                  options={options}
                  caption={
                    stageManaged
                      ? stageManagedOptionsNote(managedByStages, intl)
                      : intl.formatMessage(messages.lockedOptionsCaption)
                  }
                />
              ) : (
                <div className="flex flex-col gap-4">
                  {options.map((option, index) => (
                    <Surface
                      key={optionKeys[index] ?? `option-${index}`}
                      noContainer
                      spacing="sm"
                      shadow="xs"
                      series="accent"
                      className="w-full overflow-visible!"
                    >
                      <div className="flex items-start gap-4">
                        <div className="min-w-0 flex-1">
                          <UnconnectedField
                            name={`option-${index + 1}-label`}
                            label={intl.formatMessage(
                              variableValuesMessages.optionLabelField,
                              // The one-based position is passed as text, not as
                              // a number: the researcher reads it as this row's
                              // name, and a grouped thousands separator would
                              // make it a different name.
                              { index: String(index + 1) },
                            )}
                            component={LocalizedOptionLabelField}
                            value={option.label}
                            onChange={(label: LocalizedString | undefined) => {
                              markEdited(labelCell(index), label, option.label);
                              const next = [...options];
                              next[index] =
                                label === undefined
                                  ? {
                                      ...(option.id !== undefined && {
                                        id: option.id,
                                      }),
                                      value: option.value,
                                    }
                                  : { ...option, label };
                              replaceOptions(next);
                            }}
                            required
                            readOnly={interactionDisabled}
                            errors={optionLabelIssues(
                              index,
                              options,
                              localization,
                            )}
                            showErrors={
                              hasEdited(labelCell(index)) &&
                              optionLabelIssues(index, options, localization)
                                .length > 0
                            }
                          />
                          <BesideEachOther beside={rowChoice !== undefined}>
                            <UnconnectedField
                              name={`option-${index + 1}-value`}
                              label={intl.formatMessage(
                                messages.optionValueField,
                                {
                                  index: String(index + 1),
                                },
                              )}
                              component={InputField}
                              value={String(option.value)}
                              onChange={(value) => {
                                const next = [...options];
                                next[index] = {
                                  ...option,
                                  value: parseOptionValue(value ?? ''),
                                };
                                replaceOptions(next);
                              }}
                              required
                              readOnly={interactionDisabled}
                            />
                            {rowChoice !== undefined && (
                              <UnconnectedField
                                name={`option-${index + 1}-choice`}
                                label={rowChoice.label(String(index + 1))}
                                component={NativeSelectField}
                                options={[...rowChoice.choices]}
                                value={choiceOnRow(index)}
                                onChange={(next) => {
                                  if (typeof next !== 'string') return;
                                  const key = optionKeys[index];
                                  if (key === undefined) return;
                                  setRowChoices((current) => ({
                                    ...current,
                                    [key]: next,
                                  }));
                                }}
                                required
                                readOnly={interactionDisabled}
                              />
                            )}
                          </BesideEachOther>
                        </div>
                        <IconButton
                          icon={<Trash2 aria-hidden="true" />}
                          aria-label={`Remove option ${index + 1}`}
                          lang="en"
                          color="destructive"
                          disabled={interactionDisabled}
                          onClick={() => {
                            setOptionKeys((current) =>
                              current.filter(
                                (_, keyIndex) => keyIndex !== index,
                              ),
                            );
                            replaceOptions(
                              options.filter(
                                (_, optionIndex) => optionIndex !== index,
                              ),
                            );
                          }}
                        />
                      </div>
                    </Surface>
                  ))}
                  <Button
                    type="button"
                    color="primary"
                    icon={<Plus aria-hidden="true" />}
                    disabled={interactionDisabled}
                    onClick={() => {
                      setOptionKeys((current) => [
                        ...current,
                        `new-option-${optionKeySequence.current++}`,
                      ]);
                      replaceOptions([
                        ...options,
                        { id: createOptionId(), value: '' },
                      ]);
                    }}
                  >
                    {intl.formatMessage(variableValuesMessages.addOption)}
                  </Button>
                </div>
              )}
              {optionErrors.length > 0 && (
                <ul
                  id={`${statusId}-option-errors`}
                  className="text-destructive-ink mt-3 list-disc ps-5"
                >
                  {/* An option issue's message is a plain string carrying either
                      this package's own encoded descriptor or a wording the
                      schema wrote, and this list is our own markup rather than a
                      field's error region, so it is decoded here and passed
                      through untouched when it is not one of ours. */}
                  {optionErrors.map((message) => (
                    <li key={message}>
                      {formatMessageError(message, intl) ?? message}
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
          )}
          {optionsShape === 'boolean' && booleanAnswersEditable && (
            <fieldset className="mb-8 min-w-0">
              <legend className="font-heading mb-2 font-bold">
                {intl.formatMessage(variableValuesMessages.answersLegend)}
              </legend>
              <p className="text-muted mb-4 text-sm">
                {intl.formatMessage(variableValuesMessages.answersHint)}
              </p>
              <VariableBooleanAnswerFields
                answers={booleanAnswers}
                onChange={replaceAnswer}
                issues={answerIssues}
                readOnly={interactionDisabled || optionsLocked}
              />
            </fieldset>
          )}
          {optionsShape === 'boolean' && !booleanAnswersEditable && (
            <fieldset className="mb-8 min-w-0">
              <legend className="font-heading mb-2 font-bold">
                {intl.formatMessage(messages.heldAnswersLegend)}
              </legend>
              <LockedOptions
                options={heldBooleanAnswers}
                caption={intl.formatMessage(
                  heldAnswersReason === 'values'
                    ? messages.heldAnswerValuesCaption
                    : messages.heldAnswersCaption,
                )}
              />
            </fieldset>
          )}

          {parameterShape !== null && (
            <fieldset
              className="mb-8 min-w-0"
              aria-invalid={blockParameterErrors.length > 0 || undefined}
              aria-describedby={
                blockParameterErrors.length > 0
                  ? `${statusId}-parameter-errors`
                  : undefined
              }
            >
              <legend className="font-heading mb-2 font-bold">
                {intl.formatMessage(
                  variableParametersMessages.parametersLegend,
                )}
              </legend>
              <p className="text-muted mb-4 text-sm">
                {intl.formatMessage(variableParametersMessages.parametersHint)}
              </p>
              {blockParameterErrors.length > 0 && (
                <ul
                  id={`${statusId}-parameter-errors`}
                  className="text-destructive-ink mb-3 list-disc ps-5"
                >
                  {/* Decoded here for the reason the option list above is: a
                      refusal about the whole block is held as an encoded
                      descriptor so it follows a change of language, and this
                      list is our own markup rather than a field's error
                      region, which decodes its own. */}
                  {blockParameterErrors.map((message) => (
                    <li key={message}>
                      {formatMessageError(message, intl) ?? message}
                    </li>
                  ))}
                </ul>
              )}
              <VariableParameterFields
                shape={parameterShape}
                parameters={draft.parameters}
                onChange={replaceParameter}
                issues={parameterIssues}
                readOnly={interactionDisabled}
              />
            </fieldset>
          )}

          {/* A date picker's earliest and latest dates, as the rules they are
              to the participant. Stored in the settings above, so they are
              written with them and refused by the same check at the save. */}
          {parameterShape === 'datePicker' && (
            <fieldset className="mb-8 min-w-0">
              <legend className="font-heading mb-2 font-bold">
                {intl.formatMessage(validationSectionMessages.sectionTitle)}
              </legend>
              <DateBoundRows
                dateBounds={{
                  resolution: dateResolutionOf(draft.parameters),
                  min: boundText(readParameters(draft.parameters).min),
                  max: boundText(readParameters(draft.parameters).max),
                  // The block's own refusals are listed with the settings.
                  issues: {
                    min: parameterIssues.min ?? [],
                    max: parameterIssues.max ?? [],
                  },
                  onChange: replaceParameter,
                }}
                readOnly={interactionDisabled}
              />
            </fieldset>
          )}

          {/* In the dialog's fixed footer, Cancel first, which is the
              convention every other dialog in the package follows
              (`fresco-ui/dialogs/Dialog.tsx`). Portalled rather than handed up
              as a render prop, so what the buttons say and whether they may be
              pressed stays this editor's own state; the submit names the form
              it submits, because the browser follows the DOM rather than the
              React tree. */}
          {inDialog ? (
            footerSlot !== null && createPortal(actions, footerSlot)
          ) : (
            <div className="flex justify-end">{actions}</div>
          )}
        </form>
      </EnclosingHeadingLevel>
    </Surface>
  );
}

/**
 * An options list a stage manages is not this editor's to write, so a save of
 * the rest of the attribute leaves it exactly as the host holds it.
 */
function withoutStageManagedOptions(
  draft: CodebookVariableDraft,
  stageManaged: boolean,
): CodebookVariableDraft {
  if (!stageManaged) return draft;
  const { options: _options, ...rest } = draft;
  return rest;
}

function draftWithLockedOptions(
  draft: CodebookVariableDraft,
  lockedOptions: readonly OptionSeed[] | null,
): CodebookVariableDraft {
  if (lockedOptions === null) return draft;
  return {
    ...draft,
    // Each attribute created on the set gets options of its own: an option id
    // is unique across the protocol.
    options: lockedOptions.map((option) => ({
      ...option,
      id: createOptionId(),
    })),
    readOnly: true,
  };
}

function draftOwnedByVariableEditor(
  draft: Readonly<SectionDoc>,
  storedOptions: unknown,
  persistLockedOptions: boolean,
  includeTypeMetadata: boolean,
  parameterShape: ParameterShape | null,
  optionsShape: OptionsShape | null,
): CodebookVariableDraft {
  const owned: Record<string, unknown> = Object.create(null);
  const properties = includeTypeMetadata
    ? [...VARIABLE_EDITOR_PROPERTIES, ...TYPE_OWNED_PROPERTIES]
    : VARIABLE_EDITOR_PROPERTIES;
  for (const property of properties) {
    if (Object.hasOwn(draft, property)) owned[property] = draft[property];
  }
  const options = optionsForShape(optionsShape, draft.options, storedOptions);
  if (options === undefined) delete owned.options;
  else owned.options = options;
  // Written with them, for the reason the parameters block writes it: the pair
  // and the control that shows them cannot be committed out of step, and a
  // host opens this editor on the control the researcher has just chosen
  // rather than the one the codebook still records.
  //
  // Asked of the TYPE rather than of the answer `optionsShapeFor` gives,
  // because boolean is the one type whose control decides whether the pair
  // exists at all — so both directions have to land the control with the
  // answers that depend on it. Written only in the direction that ADDS the
  // pair, the other direction deletes the words the researcher wrote and
  // commits a variable still recording the control that showed them: a
  // participant then meets the default Yes/No where those words used to be.
  if (
    draft.type === VariableTypes.boolean &&
    Object.hasOwn(draft, 'component')
  ) {
    owned.component = draft.component;
  }
  if (parameterShape !== null) {
    if (Object.hasOwn(draft, 'component')) owned.component = draft.component;
    const parameters = parametersForShape(parameterShape, draft.parameters);
    if (parameters === undefined) delete owned.parameters;
    else owned.parameters = parameters;
  }
  if (persistLockedOptions) owned.readOnly = true;
  return owned;
}

/**
 * A created variable's draft, with its parameters and its answers narrowed to
 * the shapes the attribute and its chosen control actually take.
 *
 * Create mode submits the draft whole, so a block still holding what the
 * control before it needed would be sent as authored and refused by the
 * schema — the same pruning the update path gets from
 * `draftOwnedByVariableEditor`.
 */
function draftWithOwnedBlocks(
  draft: CodebookVariableDraft,
  storedOptions: unknown,
  parameterShape: ParameterShape | null,
  optionsShape: OptionsShape | null,
): CodebookVariableDraft {
  const next: Record<string, unknown> = { ...draft };
  if (parameterShape !== null) {
    const parameters = parametersForShape(parameterShape, draft.parameters);
    if (parameters === undefined) delete next.parameters;
    else next.parameters = parameters;
  }
  // Asked of every shape, the one that holds no list included — the same rule
  // `draftOwnedByVariableEditor` follows. A control that shows no answers has
  // to write the attribute without them: a create draft reaches this editor
  // from the row that authored it, so a boolean moved from `Boolean` to
  // `Toggle` arrives still carrying the pair, and the toggle's strict schema
  // has no `options` key to put it under. Left in, the request is refused
  // against a list the editor renders no fields for, so there is nothing to
  // clear it with and the attribute can never be created at all.
  //
  // A choice list is still passed through as authored, so an unauthored one
  // reaches the document builder to be refused there — see `optionsForShape`.
  const options = optionsForShape(optionsShape, draft.options, storedOptions);
  if (options === undefined) delete next.options;
  else next.options = options;
  return next;
}

/**
 * A date picker records the resolution its dates are stored at, even when the
 * researcher never opens the control that chooses it.
 *
 * The interview assumes a full date when the protocol declares none, so an
 * absent resolution is not an open question — it is an unstated answer, and
 * one every bound the researcher goes on to author is judged against. Seeding
 * it here means the control opens showing what the runtime will do rather than
 * showing nothing, and a save from this editor records it.
 */
function draftWithSeededResolution(
  draft: CodebookVariableDraft,
): CodebookVariableDraft {
  if (parameterShapeFor(draft.type, draft.component) !== 'datePicker') {
    return draft;
  }
  const parameters = readParameters(draft.parameters);
  if (typeof parameters.type === 'string') return draft;
  return {
    ...draft,
    parameters: { ...parameters, type: DEFAULT_DATE_RESOLUTION },
  };
}

function variableEditorReplaceProperties(
  includeTypeMetadata: boolean,
  parameterShape: ParameterShape | null,
  stageManagedOptions: boolean,
): readonly string[] {
  return [
    ...new Set([
      ...VARIABLE_EDITOR_PROPERTIES,
      ...(stageManagedOptions ? [] : OPTIONS_OWNED_PROPERTIES),
      ...(includeTypeMetadata ? TYPE_OWNED_PROPERTIES : []),
      ...(parameterShape === null ? [] : PARAMETER_OWNED_PROPERTIES),
    ]),
  ];
}

function updateLeavesVariableUnchanged(
  authoritativeVariable: Readonly<SectionDoc>,
  submittedDraft: Readonly<SectionDoc>,
  replaceProperties: readonly string[],
): boolean {
  const nextVariable: Record<string, unknown> = {
    ...authoritativeVariable,
  };
  for (const property of replaceProperties) delete nextVariable[property];
  for (const [property, value] of Object.entries(submittedDraft)) {
    nextVariable[property] = value;
  }
  return canonicalize(nextVariable) === canonicalize(authoritativeVariable);
}

function draftForType(
  draft: Readonly<SectionDoc>,
  nextType: VariableType,
): CodebookVariableDraft {
  if (draft.type === nextType) return draft;
  const next: Record<string, unknown> = { ...draft, type: nextType };

  // Input controls and their parameters are selected for one variable type;
  // no component name or parameter shape is portable across a type change.
  delete next.component;
  delete next.parameters;

  // Keep only target-supported, value-independent rules — the same reading a
  // form-field row applies to the rules it is holding for an attribute it has
  // not created yet, which is why it is `rulesSurvivingTypeChange`'s to give.
  const { kept } = rulesSurvivingTypeChange(
    isRecord(next.validation) ? next.validation : {},
    nextType,
  );
  if (Object.keys(kept).length > 0) {
    next.validation = kept;
  } else {
    delete next.validation;
  }

  // Encryption round-trips strings and is valid only for node text values.
  if (nextType !== VariableTypes.text) delete next.encrypted;

  // Asked of the type with no control beside it, because the control has just
  // been deleted above — which is also why a boolean lands here holding no
  // list: the pair belongs to the control that shows it, and the type change
  // has left the new type with none.
  if (optionsShapeFor(nextType, undefined) === 'choice') {
    if (optionsShapeFor(draft.type, draft.component) !== 'choice') {
      next.options = [];
    }
  } else {
    delete next.options;
  }
  return next;
}

function variableFromDocument(
  document: Readonly<SectionDoc>,
  variableId: string,
): Readonly<SectionDoc> | null {
  if (!isRecord(document.variables)) return null;
  const variable = document.variables[variableId];
  return isRecord(variable) ? variable : null;
}

function readEditableOptions(value: unknown): EditableOption[] {
  if (!Array.isArray(value)) return [];
  return value.map((option) => {
    const label = isRecord(option)
      ? asLocalizedString(option.label)
      : undefined;
    return {
      ...(isRecord(option) &&
        typeof option.id === 'string' && { id: option.id }),
      ...(label === undefined ? {} : { label }),
      value:
        isRecord(option) &&
        (typeof option.value === 'string' || typeof option.value === 'number')
          ? option.value
          : '',
    };
  });
}

function parseOptionValue(value: string): string | number {
  const normalized = toCanonicalText(value);
  if (/^-?(?:0|[1-9]\d*)$/.test(normalized)) {
    const numberValue = Number(normalized);
    if (Number.isSafeInteger(numberValue)) return numberValue;
  }
  return normalized;
}

function variableTypeFrom(value: unknown): VariableType | null {
  for (const option of VARIABLE_TYPE_OPTIONS) {
    if (option.value === value) return option.value;
  }
  return null;
}

function messagesAt(
  issues: readonly CodebookDraftIssue[],
  property: string,
): string[] {
  return issues
    .filter((issue) => issue.path[0] === property)
    .map((issue) => issue.message);
}

/**
 * The refusals about one of a boolean's two answers, filed under the answer
 * they belong to.
 *
 * Anchored at the position rather than at the value it records, because that
 * is where the control the researcher has to fix in is: the pair is rendered
 * in the order the protocol stores it.
 */
function booleanAnswerMessages(
  issues: readonly CodebookDraftIssue[],
): BooleanAnswerIssues {
  const byAnswer: Record<number, string[]> = {};
  for (const issue of issues) {
    if (issue.path[0] !== 'options') continue;
    const index = issue.path[1];
    if (typeof index !== 'number') continue;
    (byAnswer[index] ??= []).push(issue.message);
  }
  return byAnswer;
}

/**
 * The parameter refusals, filed under the control each one belongs to.
 *
 * `['parameters']` with nothing after it belongs to the block as a whole and
 * is filed under `PARAMETERS_BLOCK`, so a complaint about no one setting still
 * has somewhere to be read.
 */
function parameterMessages(
  issues: readonly CodebookDraftIssue[],
): Record<string, string[]> {
  const byControl: Record<string, string[]> = {};
  for (const issue of issues) {
    if (issue.path[0] !== 'parameters') continue;
    const key = issue.path[1];
    const bucket = typeof key === 'string' ? key : PARAMETERS_BLOCK;
    (byControl[bucket] ??= []).push(issue.message);
  }
  return byControl;
}

/**
 * The refusals in this batch that already read as sentences for a researcher.
 *
 * `buildUpdateVariableRequest` parses the whole entity, so its issues arrive
 * anchored inside the entity document at `variables/<id>/…`, one level deeper
 * than the ones `VariableSchema` raises about the draft on screen. The ones
 * anchored at a RULE are the record-level refinements — a validation rule the
 * attribute's options can no longer satisfy, "answer at least three" with two
 * options left — and their message names the rule and the values that cannot
 * both hold, exactly as `findDraftContradictions` writes them for the
 * validation editor.
 *
 * Reported against the form rather than against a control, for two reasons:
 * validation rules belong to the separate validation surface, so this editor
 * has no control to hang them on; and the rule that can no longer hold may
 * belong to a DIFFERENT attribute than the one being edited — `<id>` is
 * whichever variable the analyser chose to anchor the strip at — in which case
 * the message names that attribute and nothing on this form is wrong.
 *
 * Everything else `validateEntityDocument` can raise is a shape complaint
 * written for whoever reads a log, and keeps the package's own copy for a save
 * that did not happen. See `compoundFailureCopy`.
 */
function contradictionMessages(
  issues: readonly CodebookDraftIssue[],
): string[] {
  return issues
    .filter(
      (issue) =>
        issue.path[0] === 'variables' && issue.path[2] === 'validation',
    )
    .map((issue) => issue.message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * An option's value and the host's choice for it, side by side where the row
 * has the room, and stacked where it does not. Without a host choice the value
 * field is laid out exactly as it always was.
 */
function BesideEachOther({
  beside,
  children,
}: Readonly<{ beside: boolean; children: ReactNode }>) {
  if (!beside) return <>{children}</>;
  return (
    <div className="@container">
      <div className="grid gap-x-4 @min-[32rem]:grid-cols-2">{children}</div>
    </div>
  );
}

/**
 * A list of answers as they stand, with the reason they cannot be edited here.
 *
 * Two things read it: an option list one kind of interview step owns, and the
 * answers of a boolean this editor's two-answer fieldset cannot show. Both are
 * the same thing to the researcher — what a participant will be offered, and
 * an editor saying it is not theirs to change — so the caption is what differs
 * between them, and it is passed in rather than chosen from a flag.
 */
function LockedOptions({
  options,
  caption,
}: {
  options: readonly Readonly<{
    label?: LocalizedString;
    value: string | number | boolean;
  }>[];
  caption: string;
}) {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  return (
    <div className="bg-surface-2 text-surface-2-contrast relative rounded p-4">
      <Lock aria-hidden="true" className="absolute inset-e-4 top-4 size-4" />
      <table className="w-full text-sm">
        <caption className="pe-8 pb-2 text-start">{caption}</caption>
        <thead>
          <tr className="text-start">
            <th className="pb-2 font-bold">
              {intl.formatMessage(messages.lockedOptionLabelHeader)}
            </th>
            <th className="pb-2 font-bold">
              {intl.formatMessage(messages.lockedOptionValueHeader)}
            </th>
          </tr>
        </thead>
        <tbody>
          {options.map((option, index) => {
            const label = localize(option.label);
            return (
              <tr key={`${String(option.value)}-${index}`}>
                <td className="py-1" lang={label.lang} dir={label.dir}>
                  {label.text}
                </td>
                <td className="font-monospace py-1">{String(option.value)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A date bound as the draft holds it, or `undefined` when there is none. */
const boundText = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;
