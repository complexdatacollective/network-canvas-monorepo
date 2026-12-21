import { useMemo, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import CheckboxGroupField from '@codaco/fresco-ui/form/fields/CheckboxGroup';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  attributesReadByFunction,
  type ConditionRule,
  type DynamicValueRole,
  type FilterRule,
  type Functions,
  getStageNodeTypes,
  type NodeDefinition,
  type Stage,
  stageMapsColumnTo,
  type Variable,
  VariableTypes,
} from '@codaco/protocol-validation';

import { documentWithUpdatedVariable } from '../../../codebook/editing.ts';
import { useCodebookSectionWrite } from '../../../codebook/writes.ts';
import { READ_ONLY_MESSAGE } from '../../../form/readOnlyRefusal.ts';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { useLocalizedText } from '../../../localization/ProtocolLocalization.tsx';
import { stageNameMessages } from '../../../naming/stageNameInternals.ts';
import type { CodebookSubject } from '../../../protocol-context.ts';
import { isPresenceOperator } from '../../../rules/operators.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';
import { anonymisationMessages } from './anonymisationMessages.ts';

/**
 * Encryption protects TEXT only.
 *
 * The interview encrypts string values; a number or a date flagged encrypted
 * would be written to the database in the clear, and the researcher would have
 * been told otherwise. So only text attributes are offered — and an attribute
 * that stops being text stops being offered, which is why this list is read
 * from the codebook every render rather than remembered.
 */
const TEXT = VariableTypes.text;

type NodeTypeView = Readonly<{
  typeId: string;
  name: string;
  options: readonly Readonly<{ value: string; label: string }>[];
  encrypted: readonly string[];
  /** Whether the type protects anything at all, which is what its switch says. */
  hasEncrypted: boolean;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The rules in one stage: its own filter, each filter of a narrative's
 * presets, its skip logic, the filter of each side panel, and the rules of its
 * conditions, which its text's logic chooses by. The protocol schema refuses a
 * comparison on an encrypted attribute in every one of them. Rules are
 * checked without the participant's passphrase, and the rows of a panel's
 * data file never carry an encrypted attribute, because no column can be
 * mapped to one.
 */
const stageRules = (stage: Readonly<Stage>) => [
  ...('filter' in stage ? (stage.filter?.rules ?? []) : []),
  ...(stage.type === 'Narrative' ? stage.presets : []).flatMap(
    (preset) => preset.filter?.rules ?? [],
  ),
  ...(stage.skipLogic?.filter.rules ?? []),
  ...('panels' in stage ? (stage.panels ?? []) : []).flatMap(
    (panel) => panel.filter?.rules ?? [],
  ),
  ...Object.values(stage.conditions ?? {}).flatMap(
    (condition) => condition.rules,
  ),
];

type Variables = Readonly<Record<string, Variable>>;

/**
 * The variables of the node type `typeId` that a node of `role` on `stage`
 * may have, for a function that the stage's rules compare: the stage's node
 * roles are nodes of one of the stage's node types, and the two ends of an
 * edge are nodes of any type, as the schema reads them.
 */
const typeVariablesFor =
  (stage: Readonly<Stage>, typeId: string, variables: Variables) =>
  (role: DynamicValueRole): readonly Variables[] => {
    if (role === 'ego' || role === 'edge') return [];
    if (role === 'edgeFrom' || role === 'edgeTo') return [variables];
    return getStageNodeTypes(stage).includes(typeId) ? [variables] : [];
  };

/**
 * Whether `rule` compares the answers of the node attribute `variableId` of
 * the type `typeId`: a rule on the attribute, or a rule on a function of
 * `functions` whose result may come from it, directly or through other
 * functions (`attributesReadByFunction`). A rule that only checks whether
 * there is an answer still works once it is encrypted, so it does not count.
 */
const comparesAttribute = (
  rule: FilterRule | ConditionRule,
  functions: Functions,
  variablesFor: (role: DynamicValueRole) => readonly Variables[],
  typeId: string,
  variableId: string,
): boolean => {
  if (
    !('operator' in rule.options) ||
    isPresenceOperator(rule.options.operator)
  ) {
    return false;
  }
  if (rule.type === 'function') {
    return attributesReadByFunction(
      rule.options.function,
      functions,
      variablesFor,
    ).some(
      (read) => read.variableId === variableId && read.variable !== undefined,
    );
  }
  return (
    rule.type === 'node' &&
    rule.options.type === typeId &&
    'attribute' in rule.options &&
    rule.options.attribute === variableId
  );
};

/**
 * How many rules each stage holds that compare one node attribute's answers
 * (`comparesAttribute`).
 */
const stagesWithComparisonsOn = (
  stages: readonly Readonly<Stage>[],
  typeId: string,
  variableId: string,
  variables: Variables,
): readonly Readonly<{ stage: Readonly<Stage>; ruleCount: number }>[] =>
  stages.flatMap((stage) => {
    const functions = stage.functions ?? {};
    const variablesFor = typeVariablesFor(stage, typeId, variables);
    const ruleCount = stageRules(stage).filter((rule) =>
      comparesAttribute(rule, functions, variablesFor, typeId, variableId),
    ).length;
    return ruleCount === 0 ? [] : [{ stage, ruleCount }];
  });

/**
 * How many rules in the conditions of the node type `typeId` compare one of
 * its attributes' answers (`comparesAttribute`). Its Label and dynamic
 * attributes choose their wording by those conditions, and the protocol
 * schema refuses a comparison on an encrypted attribute there as it does on
 * a stage. A node type's conditions read only the node itself, so no other
 * entity type's conditions can compare its attributes.
 */
const typeComparisonsOn = (
  definition: Partial<NodeDefinition> | undefined,
  typeId: string,
  variableId: string,
): number => {
  const functions = definition?.functions ?? {};
  const variables = definition?.variables ?? {};
  const variablesFor = (role: DynamicValueRole): readonly Variables[] =>
    role === 'node' ? [variables] : [];
  return Object.values(definition?.conditions ?? {})
    .flatMap((condition) => condition.rules)
    .filter((rule) =>
      comparesAttribute(rule, functions, variablesFor, typeId, variableId),
    ).length;
};

/**
 * Every attribute of one type carrying the flag, read from the AUTHORITATIVE
 * document rather than from the view the researcher clicked.
 *
 * The sweep is written against what the codebook holds at the moment the lock
 * is taken, so an attribute a collaborator encrypted while the confirmation
 * was on screen is cleared too — the researcher has just said no attribute of
 * this type should be encrypted, and leaving that one would contradict the
 * switch they are looking at.
 */
const encryptedVariableIds = (document: SectionDoc): readonly string[] => {
  const variables = document.variables;
  if (!isRecord(variables)) return [];
  return Object.entries(variables).flatMap(([id, variable]) =>
    isRecord(variable) && variable.encrypted === true ? [id] : [],
  );
};

/**
 * One type's text attributes, behind a switch of its own.
 *
 * A switch rather than a heading, because "no attribute of this type is
 * encrypted" is a decision a researcher makes about a whole type and would
 * otherwise be a study's worth of clicks, one box at a time. Switching it off
 * is what runs the sweep — see `EncryptedAttributesSection` — and switching it
 * on only opens the panel: choosing nothing yet is not a change to the
 * codebook.
 *
 * A plain `Section` rather than the package's `BuilderSection`, because
 * `encrypted` is a property of a CODEBOOK attribute and not a stage field:
 * there are no form values under this panel for a capability's own discard to
 * throw away; the change it makes is kept with the stage's draft as a codebook
 * change (see `StagedCodebookStore`).
 */
function NodeTypeAttributes({
  view,
  switchGeneration,
  disabled,
  onChange,
  onRequestOpenChange,
}: Readonly<{
  view: NodeTypeView;
  /**
   * Bumped to re-seed this type's switch from the codebook, and nothing else.
   *
   * `Section` takes `defaultOpen` as an initial value and ignores later ones,
   * which is right for a panel the researcher opened — an ordinary re-render
   * must not close one they opened over a type that protects nothing yet. It
   * is wrong for a change a COLLABORATOR made: an attribute they encrypted
   * would sit behind a switch saying the type protects nothing, with the only
   * affordance that could clear it behind that switch, and a type they cleared
   * would leave the switch standing over nothing.
   */
  switchGeneration: number;
  disabled: boolean;
  onChange: (next: readonly unknown[]) => void;
  onRequestOpenChange: (open: boolean) => Promise<boolean>;
}>) {
  const intl = useAppIntl();

  return (
    <Section
      key={switchGeneration}
      // The researcher's name for the type reads in its own direction.
      title={
        <span dir="auto" className="text-match-parent">
          {view.name}
        </span>
      }
      description={intl.formatMessage(
        anonymisationMessages.typeSwitchDescription,
      )}
      disabled={disabled}
      toggleable
      // Open on a type that already protects something, which is also the one
      // state where a stranded flag on a retyped attribute is visible: the
      // switch stands on, and switching it off is what takes the flag away.
      defaultOpen={view.hasEncrypted}
      onOpenChange={onRequestOpenChange}
    >
      {view.options.length === 0 ? (
        <Paragraph margin="none" emphasis="muted">
          {intl.formatMessage(anonymisationMessages.noTextAttributes)}
        </Paragraph>
      ) : (
        <UnconnectedField<typeof CheckboxGroupField>
          name={`encrypted-attributes-${view.typeId}`}
          component={CheckboxGroupField}
          // Named for the type as well, and hidden: the section's own heading
          // says the type once for a reader who can see it, and a screen
          // reader meeting the group on its own has to be told which type's
          // attributes these are.
          label={`Encrypted attributes for ${view.name}`}
          labelHidden
          options={[...view.options]}
          value={[...view.encrypted]}
          disabled={disabled}
          onChange={(next) => onChange(next ?? [])}
        />
      )}
    </Section>
  );
}

/**
 * Which attributes the participant's passphrase protects.
 *
 * `encrypted` is a property of a CODEBOOK attribute, not of this stage: it
 * decides how the interview stores that attribute wherever it is collected,
 * and it outlives any stage that happens to switch it on. So a change here is
 * a codebook edit — but one made while editing this stage, and so part of
 * that edit like every codebook change made inside a stage editor: kept with
 * the stage's draft, saved with the stage, and undone by cancelling it (see
 * `StagedCodebookStore`). The section is composed into this editor because
 * this is where a researcher goes looking for it.
 *
 * Nothing here is mirrored locally. The list, the checkboxes and their state
 * are read from the codebook as the editor shows it every render, so a type or an
 * attribute a collaborator changes — including one that stops being text —
 * is reflected here without this section issuing anything of its own. Each
 * type's switch is the one thing a component underneath holds state for, and
 * it is re-seeded from the codebook whenever a collaborator moves what the
 * type protects; see `switchGenerations` below.
 *
 * Each type is a switch of its own, and switching one off un-encrypts every
 * attribute of that type at once, as Architect's does: saying "this type is
 * not protected after all" is otherwise a study's worth of clicks, one box at
 * a time, each its own codebook change. The loss is real, so it is confirmed
 * first.
 */
export default function EncryptedAttributesSection() {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const { readOnly } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const writeCodebookSection = useCodebookSectionWrite();
  /**
   * What was announced last. English, like every screen-reader-only string,
   * so it is the sentence itself rather than an encoded message.
   */
  const [announcement, setAnnouncement] = useState('');
  /**
   * Why the last change was refused, encoded for the same reason, and in which
   * register to say it: a section somebody else is holding is not a fault —
   * the change is fine and lands once they are finished — so it is a notice
   * rather than an error, exactly as every other codebook writer says it.
   */
  const [failure, setFailure] = useState<
    Readonly<{ message: string; held: boolean }> | undefined
  >(undefined);
  const { confirm } = useDialog();
  /**
   * Whether this researcher may still write, at the moment a decision is acted
   * on rather than at the moment it was asked for.
   *
   * The sweep waits on a confirmation the researcher answers in their own
   * time, and the lock can go in that window. The stage's read-only state does
   * not reach the codebook — `encrypted` lives in a codebook section with a
   * lock of its own, which a host grants a spectating editor — so nothing
   * downstream would refuse the write. A deferred create asks the same
   * question of its own slot (`useCreateAttributeForSlot`'s `liveTarget`).
   */
  const writable = useLatest(!readOnly);

  const nodeTypes = useMemo<readonly NodeTypeView[]>(() => {
    const definitions = protocolContext.codebook.node ?? {};
    return Object.entries(definitions)
      .map(([typeId, definition]): NodeTypeView => {
        const all = Object.entries(definition.variables ?? {});
        const variables = all.filter(([, variable]) => variable.type === TEXT);
        return {
          typeId,
          name: definition.name,
          options: variables
            .map(([value, variable]) => ({ value, label: variable.name }))
            .toSorted((left, right) => left.label.localeCompare(right.label)),
          encrypted: variables
            .filter(([, variable]) => variable.encrypted === true)
            .map(([value]) => value),
          hasEncrypted: all.some(([, variable]) => variable.encrypted === true),
        };
      })
      .toSorted((left, right) => left.name.localeCompare(right.name));
  }, [protocolContext]);

  /**
   * How many times each type's switch has been re-seeded from the codebook.
   *
   * A switch is a projection of the authoritative document — "this type
   * protects something" — but `Section` holds `open` itself and takes
   * `defaultOpen` only as it mounts, so once mounted it stops following the
   * codebook. Re-mounting the one type whose protection moved is what puts it
   * back, and it is done only for a move this section did not make: re-seeding
   * under a gesture in progress takes the panel away mid-edit, and a
   * researcher who opened a type that protects nothing yet must keep the empty
   * panel they opened.
   */
  const [switchGenerations, setSwitchGenerations] = useState<
    ReadonlyMap<string, number>
  >(() => new Map());
  /** What each type's switch was last seeded from. */
  const [seenProtection, setSeenProtection] = useState<
    ReadonlyMap<string, boolean>
  >(() => new Map());
  /**
   * What this section's own write will leave each type protecting.
   *
   * The codebook moving because this section wrote to it is not news to the
   * researcher: re-seeding on it would close the panel the moment they untick
   * the last attribute, mid-edit, over a section they still have open.
   */
  const [askedProtection, setAskedProtection] = useState<
    ReadonlyMap<string, boolean>
  >(() => new Map());

  // Adjusted during render rather than in an effect: a collaborator's change
  // is the codebook moving under the editor, and showing the switch it
  // replaced for a frame first is showing the researcher something untrue.
  const reseeded: string[] = [];
  let seenNow = seenProtection;
  let askedNow = askedProtection;
  for (const view of nodeTypes) {
    const seen = seenNow.get(view.typeId);
    if (seen === view.hasEncrypted) continue;
    const ours = askedNow.get(view.typeId) === view.hasEncrypted;
    seenNow = new Map(seenNow).set(view.typeId, view.hasEncrypted);
    if (askedNow.has(view.typeId)) {
      const withoutAsked = new Map(askedNow);
      withoutAsked.delete(view.typeId);
      askedNow = withoutAsked;
    }
    // A type met for the first time is seeded by mounting, not by re-mounting.
    if (seen === undefined || ours) continue;
    reseeded.push(view.typeId);
  }
  if (seenNow !== seenProtection) setSeenProtection(seenNow);
  if (askedNow !== askedProtection) setAskedProtection(askedNow);
  if (reseeded.length > 0) {
    setSwitchGenerations((generations) => {
      const next = new Map(generations);
      for (const typeId of reseeded) {
        next.set(typeId, (next.get(typeId) ?? 0) + 1);
      }
      return next;
    });
  }

  const markAsked = (typeId: string, protects: boolean) =>
    setAskedProtection((asked) => new Map(asked).set(typeId, protects));
  const clearAsked = (typeId: string) =>
    setAskedProtection((asked) => {
      const next = new Map(asked);
      next.delete(typeId);
      return next;
    });

  const setEncrypted = async (
    view: NodeTypeView,
    variableId: string,
    encrypted: boolean,
  ) => {
    const subject: CodebookSubject = { entity: 'node', type: view.typeId };
    const label =
      view.options.find((option) => option.value === variableId)?.label ??
      variableId;

    setFailure(undefined);
    const outcome = await writeCodebookSection(subject, (authoritative) => {
      const next = documentWithUpdatedVariable({
        subject,
        authoritativeDocument: authoritative,
        variableId,
        layouts: protocolContext.codebook.layouts,
        // Switching encryption off REMOVES the property rather than storing
        // `false`: absence is how the protocol schema spells "not
        // encrypted", and a stored `false` would go on saying something
        // about an attribute nobody is protecting.
        draft: encrypted ? { encrypted: true } : {},
        replaceProperties: ['encrypted'],
      });
      // Read off the document being written rather than predicted from the
      // checkbox: unticking the last TEXT attribute leaves the type
      // protecting whatever a stranded flag elsewhere in it still protects.
      markAsked(view.typeId, encryptedVariableIds(next).length > 0);
      return next;
    });
    if (outcome.status !== 'applied') {
      // Nothing landed, so the codebook has not moved and the marker would
      // otherwise swallow the next change a collaborator makes.
      clearAsked(view.typeId);
      setFailure({
        message: outcome.message,
        held: outcome.refusal.kind === 'held',
      });
      return;
    }
    setAnnouncement(
      encrypted
        ? `${label} is now encrypted.`
        : `${label} is no longer encrypted.`,
    );
  };

  /**
   * Un-encrypts every attribute of one type, in ONE write.
   *
   * One write rather than one per attribute: the whole sweep is a single
   * decision, and a lock taken and released per attribute would let a
   * collaborator's own edit land in the middle of it — leaving a type half
   * protected, which is neither of the two states the switch can show.
   */
  const clearType = async (view: NodeTypeView): Promise<boolean> => {
    const subject: CodebookSubject = { entity: 'node', type: view.typeId };
    setFailure(undefined);
    const outcome = await writeCodebookSection(subject, (authoritative) => {
      markAsked(view.typeId, false);
      return encryptedVariableIds(authoritative).reduce(
        (document, variableId) =>
          documentWithUpdatedVariable({
            subject,
            authoritativeDocument: document,
            variableId,
            layouts: protocolContext.codebook.layouts,
            draft: {},
            replaceProperties: ['encrypted'],
          }),
        authoritative,
      );
    });
    if (outcome.status !== 'applied') {
      clearAsked(view.typeId);
      setFailure({
        message: outcome.message,
        held: outcome.refusal.kind === 'held',
      });
      return false;
    }
    setAnnouncement(
      `No attribute of the ${view.name} type is encrypted any more.`,
    );
    return true;
  };

  /**
   * What one type's switch does.
   *
   * Switching ON only opens the panel: a type nobody has ticked anything for
   * has nothing to write. Switching OFF is the sweep, confirmed first because
   * it un-encrypts attributes the researcher may not be looking at — and
   * refused writes leave the switch where the researcher left it, over the
   * attributes that are still protected.
   */
  const requestOpenChange = async (
    view: NodeTypeView,
    open: boolean,
  ): Promise<boolean> => {
    if (open || !view.hasEncrypted) return true;
    const confirmed = await confirm({
      title: intl.formatMessage(anonymisationMessages.clearTypeConfirmTitle),
      description: intl.formatMessage(
        anonymisationMessages.clearTypeConfirmDescription,
        { typeName: view.name },
      ),
      confirmLabel: intl.formatMessage(
        anonymisationMessages.clearTypeConfirmLabel,
      ),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'warning',
      onConfirm: () => undefined,
    });
    if (confirmed !== true) return false;
    if (!writable()) {
      // Said rather than silently refused. Every other way this section
      // declines a change puts a sentence above it, and a switch that simply
      // sprang back would be the one refusal the researcher is left to guess
      // at — over a type they had just been asked to confirm.
      setFailure({ message: READ_ONLY_MESSAGE, held: true });
      return false;
    }
    return clearType(view);
  };

  const handleChange = (view: NodeTypeView, next: readonly unknown[]) => {
    const chosen = new Set(
      next.filter((value): value is string => typeof value === 'string'),
    );
    const current = new Set(view.encrypted);
    for (const { value, label } of view.options) {
      if (chosen.has(value) === current.has(value)) continue;
      if (chosen.has(value)) {
        // Refused before anything is written, because the codebook change
        // would leave a rule elsewhere in the protocol that the schema then
        // refuses — on a stage this editor is not editing. Unticking is never
        // refused: it is the way out of exactly that state.
        const using = stagesWithComparisonsOn(
          protocolContext.orderedStages,
          view.typeId,
          value,
          protocolContext.codebook.node?.[view.typeId]?.variables ?? {},
        );
        if (using.length > 0) {
          setFailure({
            message: createMessageError(
              anonymisationMessages.attributeUsedByRule,
              {
                attributeName: label,
                ruleCount: using.reduce(
                  (total, { ruleCount }) => total + ruleCount,
                  0,
                ),
                stageNames: {
                  list: using.map(({ stage }) => ({
                    messageError: createMessageError(
                      stageNameMessages.quotedName,
                      { stageName: localize(stage.label).text },
                    ),
                  })),
                },
              },
            ),
            // Said as a notice, as a read-only refusal is: nothing is wrong
            // with the protocol, and the tick is fine once the rule is gone.
            held: true,
          });
          continue;
        }
        // A data file is stored in the protocol without encryption, so the
        // schema refuses a column mapped to an encrypted attribute
        // (`stageMapsColumnTo` reads the mappings as the schema does).
        const mapping = protocolContext.orderedStages.filter((stage) =>
          stageMapsColumnTo(stage, view.typeId, value),
        );
        if (mapping.length > 0) {
          setFailure({
            message: createMessageError(
              anonymisationMessages.attributeMappedFromDataFile,
              {
                attributeName: label,
                stageNames: {
                  list: mapping.map((stage) => ({
                    messageError: createMessageError(
                      stageNameMessages.quotedName,
                      { stageName: localize(stage.label).text },
                    ),
                  })),
                },
              },
            ),
            held: true,
          });
          continue;
        }
        const typeRuleCount = typeComparisonsOn(
          protocolContext.codebook.node?.[view.typeId],
          view.typeId,
          value,
        );
        if (typeRuleCount > 0) {
          setFailure({
            message: createMessageError(
              anonymisationMessages.attributeUsedByTypeRule,
              {
                attributeName: label,
                ruleCount: typeRuleCount,
                typeName: view.name,
              },
            ),
            held: true,
          });
          continue;
        }
      }
      void setEncrypted(view, value, chosen.has(value));
    }
  };

  return (
    <BuilderSection
      sectionKey="encrypted-attributes"
      title={intl.formatMessage(anonymisationMessages.encryptedAttributesTitle)}
      description={intl.formatMessage(
        anonymisationMessages.encryptedAttributesDescription,
      )}
    >
      <Alert variant="info" density="compact">
        <AlertDescription>
          {intl.formatMessage(anonymisationMessages.storageNotice)}
        </AlertDescription>
      </Alert>

      {failure !== undefined && (
        <Alert
          variant={failure.held ? 'warning' : 'destructive'}
          density="compact"
        >
          <AlertDescription>
            {formatMessageError(failure.message, intl) ?? failure.message}
          </AlertDescription>
        </Alert>
      )}

      {nodeTypes.length === 0 && (
        <Paragraph margin="none" emphasis="muted">
          {intl.formatMessage(anonymisationMessages.noTypesEmptyState)}
        </Paragraph>
      )}

      {nodeTypes.map((view) => (
        <NodeTypeAttributes
          key={view.typeId}
          view={view}
          switchGeneration={switchGenerations.get(view.typeId) ?? 0}
          disabled={readOnly}
          onChange={(next) => handleChange(view, next)}
          onRequestOpenChange={(open) => requestOpenChange(view, open)}
        />
      ))}

      {/* Mounted with the section rather than with the message, so the first
          announcement updates a region that was already there. */}
      <span className="sr-only" aria-live="polite" aria-atomic="true" lang="en">
        {announcement}
      </span>
    </BuilderSection>
  );
}
