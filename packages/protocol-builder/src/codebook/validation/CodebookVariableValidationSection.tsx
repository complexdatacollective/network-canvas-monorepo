import { isEqual } from 'es-toolkit';
import { useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  formatMessageError,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Section from '@codaco/fresco-ui/Section';

import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import {
  type ProtocolBuilderProtocolContext,
  variablesForSubject,
  type CodebookSubject,
} from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { validationSectionMessages } from '../codebookMessages.ts';
import { documentWithUpdatedVariable } from '../editing.ts';
import {
  dateResolutionOf,
  hasParameterIssues,
  parameterShapeFor,
  parametersForShape,
  parametersWith,
  readParameters,
  validateParameters,
} from '../variableParameters.ts';
import {
  completeRuleValues,
  heldRuleValues,
  isValidationMap,
  ruleMapIssueForWrite,
  rulesSurvivingTypeChange,
  type StageRendering,
  type ValidationMap,
  writableRuleValues,
} from '../variableValidation.ts';
import { useCodebookSectionWrite } from '../writes.ts';
import VariableValidationEditor, {
  type DateBounds,
} from './VariableValidationEditor.tsx';

export type CodebookVariableValidationSectionProps = Readonly<{
  /** The type whose attribute is being ruled. `undefined` while none is chosen. */
  subject: CodebookSubject | undefined;
  /** The attribute, as the field above this section holds it. */
  variableId: string | undefined;
  /**
   * Said under the section's title, which has no description otherwise.
   *
   * A DESCRIPTOR, because the words belong to the section that mounts this:
   * a categorical bin's follow-up attribute is not "the attribute", it is the
   * other one, and Architect names it so. See `CategoricalBinPromptsSection`.
   */
  description?: MessageDescriptor;
  /**
   * The name of the section's region, in place of its title, for a section
   * on a stage editor's page where the settings of a field can be open over
   * it with a Validation section of their own: the field dialog of the
   * network composer's form, or the settings popover of a field in a form,
   * such as the Family Pedigree's person form. A screen reader's list of
   * landmarks cannot tell two regions that are both named "Validation" apart,
   * and the page stays in that list while the settings are open: the popover
   * is not modal, and a modal dialog leaves a field's error message, which is
   * a live region, exposed with the elements around it. The section is named
   * after its setting, such as "Quick add attribute validation" or "Name
   * validation", and its heading still reads "Validation". Only a screen
   * reader reads this name, so it is a plain English string, never a message
   * (`@codaco/app-i18n`'s README, "Text only a screen reader reads is not a
   * message").
   *
   * A section in a field's settings is named by its title: the page under
   * them has at most one other Validation section, which this names apart.
   */
  accessibleName?: string;
  /**
   * Said in place of the default title, where a stage shows several of these
   * sections and each needs a name of its own.
   */
  title?: string;
  /** Whether the field above this section is itself unavailable. */
  disabled?: boolean;
  /**
   * How the STAGE renders the attributes these rules compare, where the
   * codebook does not decide it — see `StageRendering`.
   *
   * Only a network composer's row passes one: its field keeps its own
   * `component` and `parameters` on the stage, and a rule comparing this
   * answer with another the same form asks for is satisfiable or not in the
   * renderings BOTH arrive with. Judged against the codebook's renderings
   * alone, a contradiction that row can author goes unreported and a
   * comparison its own controls make satisfiable is blocked.
   */
  stageRendering?: StageRendering;
  /**
   * Rules the mounting stage cannot let the researcher switch on, each with
   * the sentence saying why (see `VariableValidationEditor`).
   */
  unavailableRules?: Readonly<Record<string, string>>;
  /**
   * `compact` for a section inside a popover (a field's settings), where
   * every line counts (see fresco-ui's `Section`).
   */
  density?: 'default' | 'compact';
  /**
   * Gives the section a switch, like the stage editor's other optional
   * sections (see `BuilderSection`'s `capability`). It is on when the
   * attribute has rules, and switching it off removes them, after asking.
   *
   * For an attribute with rules only: the switch does not clear the earliest
   * and latest dates of a date attribute, which are not rules.
   */
  toggleable?: boolean;
  /**
   * The earliest and latest dates, for a host that stores them somewhere
   * other than the attribute's own `parameters` — a Network Composer field
   * keeps its own. `null` for a host whose control is not the date picker, so
   * the attribute's own bounds are not drawn. Omitted, the section draws and
   * writes the attribute's own bounds when the codebook collects it with the
   * date picker.
   */
  dateBounds?: DateBounds | null;
}>;

/**
 * The rules one codebook attribute's answers have to satisfy, edited where the
 * attribute is chosen.
 *
 * Architect renders this beneath every picker that binds an attribute the
 * participant TYPES into — quick add, the composer's quick add, the pedigree's
 * display label, a categorical bin's follow-up — because the attribute's own
 * rules are all that stand between the participant and an answer the study
 * cannot use, and sending the researcher to the codebook surface to set them
 * loses the thread they were on.
 *
 * The rules belong to the codebook rather than to the stage, but changing them
 * here is part of the researcher's edit of the stage: every committable change
 * is kept with the stage's draft (see `StagedCodebookStore`), so the stage has
 * unsaved work, saving it writes the rules with it, and cancelling it — or the
 * dialog this section sits in — throws them away. A rule that is half-set is
 * not kept, and its row states what is wrong with it; every other rule is
 * kept as it changes, so that closing the section (a field's settings close
 * on a click elsewhere) loses only the rule that was not finished. A map whose
 * rules contradict each other is not kept at all — the rule row states what
 * is wrong with it and the researcher corrects it.
 */
export default function CodebookVariableValidationSection({
  subject,
  variableId,
  description,
  title,
  disabled = false,
  stageRendering,
  unavailableRules,
  density = 'default',
  toggleable = false,
  dateBounds,
  accessibleName,
}: CodebookVariableValidationSectionProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const { readOnly } = useStageEditorForm();
  const variables =
    subject === undefined ? {} : variablesForSubject(protocolContext, subject);
  const variable = variableId === undefined ? undefined : variables[variableId];

  if (
    subject === undefined ||
    variableId === undefined ||
    variable === undefined
  ) {
    return null;
  }

  return (
    <VariableValidationSection
      // Remounted for each attribute, so the rules on screen and any standing
      // refusal belong to the attribute the field holds now rather than to the
      // one it held a moment ago.
      key={`${subject.entity}:${'type' in subject ? subject.type : ''}:${variableId}`}
      subject={subject}
      variableId={variableId}
      variables={variables}
      layouts={protocolContext.codebook.layouts}
      title={
        title ?? intl.formatMessage(validationSectionMessages.sectionTitle)
      }
      {...(accessibleName !== undefined && { accessibleName })}
      {...(description !== undefined && {
        description: intl.formatMessage(description),
      })}
      density={density}
      toggleable={toggleable}
      disabled={disabled || readOnly}
      {...(stageRendering === undefined ? {} : { stageRendering })}
      {...(unavailableRules === undefined ? {} : { unavailableRules })}
      {...(dateBounds === undefined ? {} : { dateBounds })}
    />
  );
}

/** An attribute's own rules, read structurally off the codebook's union. */
const validationOf = (variable: unknown): ValidationMap => {
  if (typeof variable !== 'object' || variable === null) return {};
  const validation = Reflect.get(variable, 'validation');
  return isValidationMap(validation) ? validation : {};
};

const hasRules = (validation: ValidationMap): boolean =>
  Object.keys(validation).length > 0;

const propertyOf = (variable: unknown, key: string): unknown =>
  typeof variable === 'object' && variable !== null
    ? Reflect.get(variable, key)
    : undefined;

/**
 * The kind of answer the attribute holds, which is what decides the rules on
 * offer. Read structurally for the reason `validationOf` is: the context hands
 * back the codebook's whole variable union.
 */
const typeOf = (variable: unknown): string => {
  const type = propertyOf(variable, 'type');
  return typeof type === 'string' ? type : '';
};

/** What a refused change says, and in which register it says it. */
type Refusal = Readonly<{ message: string; held: boolean }>;

function VariableValidationSection({
  subject,
  variableId,
  variables,
  layouts,
  title,
  accessibleName,
  description,
  density,
  toggleable,
  disabled,
  stageRendering,
  unavailableRules,
  dateBounds: hostDateBounds,
}: Readonly<{
  subject: CodebookSubject;
  variableId: string;
  variables: Readonly<Record<string, unknown>>;
  layouts: ProtocolBuilderProtocolContext['codebook']['layouts'];
  title: string;
  accessibleName?: string;
  description?: string;
  density: 'default' | 'compact';
  toggleable: boolean;
  disabled: boolean;
  stageRendering?: StageRendering;
  unavailableRules?: Readonly<Record<string, string>>;
  dateBounds?: DateBounds | null;
}>) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const write = useCodebookSectionWrite();
  const variable = variables[variableId];
  const committed = validationOf(variable);
  const variableType = typeOf(variable);

  /**
   * The rule map on screen, which is the codebook's (as the stage editor shows
   * it) plus whatever the researcher has switched on and not finished
   * answering.
   *
   * Held here rather than read straight from the codebook because an
   * incomplete rule is deliberately not kept: a `minLength` switched on with
   * no number yet has to stay on screen to be corrected, and a value read back
   * from the codebook would take it away again on the next render.
   */
  const [draft, setDraft] = useState<ValidationMap>(committed);
  const [refusal, setRefusal] = useState<Refusal | undefined>(undefined);
  /**
   * The rules this section last asked the codebook for, and a count that
   * re-seeds the switch.
   *
   * `Section` reads `defaultOpen` once. Rules added or removed somewhere else
   * would leave the switch saying the opposite of what the attribute has, so
   * the section is remounted for those. It is not remounted for its own
   * changes: that would close it as soon as the researcher unchecked the last
   * rule.
   */
  const [asked, setAsked] = useState<ValidationMap | undefined>(undefined);
  const [switchGeneration, setSwitchGeneration] = useState(0);
  // Adjusted during render rather than in an effect: a change made elsewhere
  // is the codebook moving under the editor, and showing the rules it
  // replaced for a frame first is showing the researcher something untrue.
  const [seen, setSeen] = useState(committed);
  /**
   * The kind of answer the rules on screen were chosen for.
   *
   * A collaborator can change it while this section is open, and a rule the
   * researcher switched on but has not finished answering is held HERE rather
   * than in the codebook — so nothing about the change would take it away. Left
   * where it was, it is a rule the new kind's editor does not draw and the
   * schema will not accept: every later change the researcher makes is refused
   * by `ruleMapIssue` over a row nobody can see, and the section stops keeping
   * anything without saying why. So the draft follows the kind, by the same
   * reading of which rules survive one that the codebook's own type control
   * and a form-field row use.
   */
  const [seenType, setSeenType] = useState(variableType);
  if (!isEqual(seen, committed)) {
    const ours = asked !== undefined && isEqual(asked, committed);
    if (!ours && hasRules(seen) !== hasRules(committed)) {
      setSwitchGeneration((generation) => generation + 1);
    }
    setAsked(undefined);
    setSeen(committed);
    setSeenType(variableType);
    // A rule still being finished is not in the codebook: it stays on screen
    // as the rules written beside it land.
    setDraft((held) => ({ ...committed, ...heldRuleValues(held) }));
  } else if (seenType !== variableType) {
    setSeenType(variableType);
    setDraft((held) => rulesSurvivingTypeChange(held, variableType).kept);
  }

  /** What is wrong with a rule map, in the words the rows state it in. */
  const ruleMapRefusal = (map: Readonly<ValidationMap>): string | undefined =>
    ruleMapIssueForWrite(
      map,
      {
        allVariables: { ...variables },
        currentVariableId: variableId,
        variableType,
        options: propertyOf(variable, 'options'),
      },
      // The attribute's own control and settings are already on the record in
      // `variables`, which is what the analyser reads them from; only a STAGE
      // that renders it with something else has anything to add.
      stageRendering,
    );

  /**
   * Gives the attribute these rules: kept with the stage's draft, and saved
   * with it (see `useCodebookSectionWrite`). Whole, because the map on screen
   * is the attribute's as the editor shows it; what a collaborator changes
   * meanwhile is kept when the stage is saved, rule by rule (`mergeEdit`).
   */
  const commit = async (next: ValidationMap): Promise<boolean> => {
    setRefusal(undefined);
    setAsked(next);
    const outcome = await write(subject, (document) =>
      documentWithUpdatedVariable({
        subject,
        authoritativeDocument: document,
        variableId,
        layouts,
        // An empty map REMOVES the key rather than storing `{}`: absence is
        // how the protocol schema spells "no rules", and a stored empty
        // object would go on saying something about an attribute nothing
        // constrains.
        draft: Object.keys(next).length === 0 ? {} : { validation: next },
        replaceProperties: ['validation'],
      }),
    );
    if (outcome.status === 'applied') return true;
    setAsked((standing) => (standing === next ? undefined : standing));
    setRefusal({
      message: outcome.message,
      held: outcome.refusal.kind === 'held',
    });
    return false;
  };

  const handleChange = (next: ValidationMap) => {
    // Cleared for every edit, not only for one that is kept: a refusal is
    // about the map that was refused, and an edit that reverts it or leaves it
    // half-set is a map the standing sentence no longer describes.
    setRefusal(undefined);
    setDraft(next);
    // A rule being finished is written once it is finished; until then the
    // attribute keeps the rule it had under that name, if any, and every
    // other change is written at once. Architect's section has no submit to
    // refuse a contradictory map with either, so such a map does not reach
    // the codebook and the row that is wrong says what is wrong with it.
    const writable = writableRuleValues(next, committed);
    if (isEqual(writable, committed)) return;
    if (ruleMapRefusal(writable) !== undefined) return;
    void commit(writable);
  };

  const requestOpenChange = async (open: boolean): Promise<boolean> => {
    if (open) return true;
    // Asked only when there is something to lose. A refused change has removed
    // nothing, so the section stays open over the rules that are still there.
    if (hasRules(committed)) {
      const confirmed = await confirm({
        title: intl.formatMessage(validationSectionMessages.clearTitle),
        description: intl.formatMessage(
          validationSectionMessages.clearDescription,
        ),
        confirmLabel: intl.formatMessage(
          validationSectionMessages.clearConfirm,
        ),
        cancelLabel: intl.formatMessage(commonMessages.cancel),
        intent: 'warning',
        onConfirm: () => undefined,
      });
      if (confirmed !== true || !(await commit({}))) return false;
    }
    setRefusal(undefined);
    setDraft({});
    return true;
  };

  const ownDateBounds = useOwnDateBounds({
    enabled:
      hostDateBounds === undefined &&
      parameterShapeFor(variableType, propertyOf(variable, 'component')) ===
        'datePicker',
    subject,
    layouts,
    variableId,
    variables,
    variable,
    committedRules: committed,
    stageRendering,
    onRefused: setRefusal,
  });
  const dateBounds = hostDateBounds ?? ownDateBounds;

  const sectionProps = {
    title,
    ...(accessibleName !== undefined && { accessibleName }),
    ...(description !== undefined && { description }),
    density,
    disabled,
  };
  const rules = (
    <>
      {refusal !== undefined && (
        <Alert variant={refusal.held ? 'warning' : 'destructive'}>
          <AlertDescription>
            {formatMessageError(refusal.message, intl) ?? refusal.message}
          </AlertDescription>
        </Alert>
      )}
      <VariableValidationEditor
        entity={subject.entity}
        variableType={variableType}
        currentVariableId={variableId}
        allVariables={variables}
        value={draft}
        onChange={handleChange}
        readOnly={disabled}
        {...(stageRendering === undefined ? {} : { stageRendering })}
        {...(unavailableRules === undefined
          ? {}
          : {
              unavailableRules,
              // A rule the codebook holds has to stay switchable, whatever the
              // switch on screen says: a removal that was refused leaves the
              // switch off over a rule still held, and judged from the draft
              // it would lock there and never be retried.
              savedRules: Object.keys(committed),
            })}
        {...(dateBounds === null || dateBounds === undefined
          ? {}
          : { dateBounds })}
      />
    </>
  );

  if (!toggleable) return <Section {...sectionProps}>{rules}</Section>;
  return (
    <Section
      key={switchGeneration}
      {...sectionProps}
      toggleable
      defaultOpen={hasRules(committed)}
      onOpenChange={requestOpenChange}
    >
      {rules}
    </Section>
  );
}

/** What a bound the section refused says, and which bound it is about. */
type BoundRefusal = Readonly<{ bound: 'min' | 'max'; message: string }>;

/**
 * The attribute's own earliest and latest dates, for the codebook's date
 * picker: read from its `parameters` and written back to them, as the rules
 * are written to its `validation` — kept with the stage's draft and saved with
 * it.
 *
 * A bound that is half-typed, after the other bound, or that would make the
 * rules contradict each other stays on screen with what is wrong with it, and
 * is not written: the rule the section already follows for a rule.
 */
function useOwnDateBounds({
  enabled,
  subject,
  layouts,
  variableId,
  variables,
  variable,
  committedRules,
  stageRendering,
  onRefused,
}: Readonly<{
  enabled: boolean;
  subject: CodebookSubject;
  layouts: ProtocolBuilderProtocolContext['codebook']['layouts'];
  variableId: string;
  variables: Readonly<Record<string, unknown>>;
  variable: unknown;
  committedRules: ValidationMap;
  stageRendering: StageRendering | undefined;
  onRefused(refusal: Refusal): void;
}>): DateBounds | undefined {
  const write = useCodebookSectionWrite();
  const committedParameters = propertyOf(variable, 'parameters');
  /** Bounds on screen that were not written, with what is wrong with them. */
  const [pending, setPending] = useState<Record<string, unknown> | undefined>(
    undefined,
  );
  const [boundRefusal, setBoundRefusal] = useState<BoundRefusal | undefined>(
    undefined,
  );
  // The codebook moving under the section — this section's own write landing,
  // or a collaborator's — replaces whatever was held back.
  const [seenParameters, setSeenParameters] = useState(committedParameters);
  if (!isEqual(seenParameters, committedParameters)) {
    setSeenParameters(committedParameters);
    setPending(undefined);
    setBoundRefusal(undefined);
  }

  if (!enabled) return undefined;

  const shown = pending ?? readParameters(committedParameters);
  const parameterIssues: Record<string, readonly string[]> = {
    ...validateParameters('datePicker', shown),
  };
  if (boundRefusal !== undefined) {
    parameterIssues[boundRefusal.bound] = [
      ...(parameterIssues[boundRefusal.bound] ?? []),
      boundRefusal.message,
    ];
  }

  const onChange = (bound: 'min' | 'max', value: string | undefined) => {
    const next = parametersWith('datePicker', shown, bound, value);
    setPending(next);
    setBoundRefusal(undefined);
    if (hasParameterIssues(validateParameters('datePicker', next))) return;
    const written = parametersForShape('datePicker', next);
    const variableRecord =
      typeof variable === 'object' && variable !== null ? variable : {};
    const contradiction = ruleMapIssueForWrite(
      completeRuleValues(committedRules),
      {
        allVariables: {
          ...variables,
          [variableId]: { ...variableRecord, parameters: written },
        },
        currentVariableId: variableId,
        variableType: typeOf(variable),
        options: propertyOf(variable, 'options'),
      },
      stageRendering,
    );
    if (contradiction !== undefined) {
      setBoundRefusal({ bound, message: contradiction });
      return;
    }
    void writeBounds(written);
  };

  const writeBounds = async (written: Record<string, unknown> | undefined) => {
    const outcome = await write(subject, (document) =>
      documentWithUpdatedVariable({
        subject,
        authoritativeDocument: document,
        layouts,
        variableId,
        // Absent rather than empty when nothing is set, for the reason an
        // empty rule map is absent.
        draft: written === undefined ? {} : { parameters: written },
        replaceProperties: ['parameters'],
      }),
    );
    if (outcome.status === 'applied') return;
    onRefused({
      message: outcome.message,
      held: outcome.refusal.kind === 'held',
    });
  };

  return {
    resolution: dateResolutionOf(shown),
    min: boundText(shown.min),
    max: boundText(shown.max),
    issues: parameterIssues,
    onChange,
  };
}

const boundText = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;
