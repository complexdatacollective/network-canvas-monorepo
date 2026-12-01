import { useMemo, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Node, { isNodeColorSequence } from '@codaco/fresco-ui/Node';
import Toggle from '@codaco/fresco-ui/Toggle';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  createProtocolObjectId,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import { shapeAssetIds } from '../codebook/customShapes.ts';
import { useNodeShapeSvgs } from '../codebook/useNodeShapeSvgs.ts';
import type { CodebookSubject } from '../protocol-context.ts';
import { codebookLabel } from '../rules/ruleCodebook.ts';
import {
  BOOLEAN_TYPE,
  BOOLEAN_TYPES,
  useVariableChoices,
} from '../sections/canvas/codebookChoices.ts';
import { useCreateAttributeForSlot } from '../sections/create-variable/useCreateAttributeForSlot.ts';
import { type EntityTypeSummary, useEntityTypes } from '../state/hooks.ts';
import { useLatest } from '../state/useLatest.ts';
import VariablePickerField from './VariablePickerField.tsx';

const messages = defineMessages({
  toggleLabel: {
    id: 'protocolBuilder.nominationField.toggleLabel',
    defaultMessage: 'Nominate nodes of type {nodeType}',
    description:
      'Accessible name of the switch on one row of the nomination settings of a Sociogram prompt in Architect. When it is on, participants can tap nodes of this type to nominate them. {nodeType} is the name that the researcher gave the node type, such as "Person". Read by the researcher who designs the protocol.',
  },
  attributeLabel: {
    id: 'protocolBuilder.nominationField.attributeLabel',
    defaultMessage: 'Boolean attribute for {nodeType}',
    description:
      'Label of the attribute picker on one row of the nomination settings of a Sociogram prompt in Architect, shown when nomination is turned on for that node type. The chosen attribute records which nodes the participant nominates. Boolean is the name of the kind of attribute that records a true or false answer. {nodeType} is the name that the researcher gave the node type. Read by the researcher who designs the protocol.',
  },
  attributeEmpty: {
    id: 'protocolBuilder.nominationField.attributeEmpty',
    defaultMessage:
      'This node type has no Boolean attributes yet. Create one to record which nodes the participant nominates.',
    description:
      'Shown under the attribute picker on one row of the nomination settings of a Sociogram prompt in Architect, when the node type of that row has no Boolean attributes. Boolean is the name of the kind of attribute that records a true or false answer. Read by the researcher who designs the protocol.',
  },
  createAttribute: {
    id: 'protocolBuilder.nominationField.createAttribute',
    defaultMessage: 'Create a new Boolean attribute',
    description:
      'Title of the dialog that adds a Boolean attribute to the codebook from the nomination settings of a Sociogram prompt in Architect. Boolean is the name of the kind of attribute that records a true or false answer. Read by the researcher who designs the protocol.',
  },
  attributeRequired: {
    id: 'protocolBuilder.nominationField.attributeRequired',
    defaultMessage:
      'Choose a Boolean attribute for each node type that has nomination turned on.',
    description:
      'Error shown under the nomination settings of a Sociogram prompt in Architect when the researcher saves the prompt while nomination is turned on for a node type that has no attribute chosen. Boolean is the name of the kind of attribute that records a true or false answer. Read by the researcher who designs the protocol.',
  },
  noNodeTypes: {
    id: 'protocolBuilder.nominationField.noNodeTypes',
    defaultMessage:
      'Choose the node types that this stage shows before you configure nomination.',
    description:
      'Shown in place of the nomination settings of a Sociogram prompt in Architect while the stage does not show any node type yet. Read by the researcher who designs the protocol.',
  },
});

/**
 * One node type that a prompt lets participants nominate: the saved shape of
 * one entry of a Sociogram prompt's `highlight` list. A type whose switch has
 * just been turned on has no `variable` until an attribute is chosen.
 */
export type NominationEntry = Readonly<{
  id: string;
  type: string;
  variable?: string;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The nomination entries in a saved or dialog value, ignoring anything else. */
export const asNominationEntries = (value: unknown): NominationEntry[] =>
  Array.isArray(value)
    ? value.filter(isRecord).flatMap((entry) => {
        const { id, type, variable } = entry;
        if (typeof id !== 'string' || typeof type !== 'string') return [];
        return [
          typeof variable === 'string' ? { id, type, variable } : { id, type },
        ];
      })
    : [];

/**
 * The same entries, as the same array, for as long as their contents are
 * unchanged. A field's starting value is part of its registration, and the row
 * dialog hands its editor a freshly built prompt on every render.
 */
function useStableEntries(entries: NominationEntry[]): NominationEntry[] {
  const [held, setHeld] = useState(entries);
  if (JSON.stringify(held) === JSON.stringify(entries)) return held;
  setHeld(entries);
  return entries;
}

type NominationRowProps = Readonly<{
  type: string;
  summary: EntityTypeSummary | undefined;
  shapeSvgs: Readonly<Record<string, string>>;
  fieldName: string;
  entry: NominationEntry | undefined;
  /** The attribute that the prompt was opened with for this type. */
  committedVariable: string | undefined;
  invalid: boolean;
  disabled: boolean;
  readOnly: boolean;
  onToggle: (type: string, on: boolean) => void;
  onVariable: (type: string, variable: string | undefined) => void;
}>;

function NominationRow({
  type,
  summary,
  shapeSvgs,
  fieldName,
  entry,
  committedVariable,
  invalid,
  disabled,
  readOnly,
  onToggle,
  onVariable,
}: NominationRowProps) {
  const intl = useAppIntl();
  const subject = useMemo<CodebookSubject>(
    () => ({ entity: 'node', type }),
    [type],
  );
  const nodeType = codebookLabel(summary?.name, type);
  // The interview writes the attribute as a tap toggles it, around the
  // codebook's rules, so it may not be one that a form field collects.
  const options = useVariableChoices({
    subject,
    types: BOOLEAN_TYPES,
    writerClass: 'unvalidated',
    ...(committedVariable === undefined
      ? {}
      : { currentValue: committedVariable }),
  });
  const { createProps, editor } = useCreateAttributeForSlot({
    subject,
    variableType: BOOLEAN_TYPE,
    title: intl.formatMessage(messages.createAttribute),
    onCreated: (variableId) => onVariable(type, variableId),
  });
  const color =
    summary?.color !== undefined && isNodeColorSequence(summary.color)
      ? summary.color
      : 'node-color-seq-1';
  const on = entry !== undefined;

  return (
    <Surface
      as="li"
      noContainer
      spacing="xs"
      shadow="none"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="inline-flex size-8 shrink-0 items-center justify-center"
        >
          <Node
            label=""
            color={color}
            shape={resolveNodeShapeReference(
              summary?.shape,
              summary?.customShapes,
              shapeSvgs,
            )}
            size="xxs"
            presentational
          />
        </span>
        <span dir="auto" className="text-match-parent flex-1 font-semibold">
          {nodeType}
        </span>
        <Toggle
          checked={on}
          onCheckedChange={(checked) => onToggle(type, checked)}
          aria-label={intl.formatMessage(messages.toggleLabel, { nodeType })}
          disabled={disabled}
          readOnly={readOnly}
        />
      </div>
      {on && (
        <UnconnectedField
          name={`${fieldName}.${type}`}
          label={intl.formatMessage(messages.attributeLabel, { nodeType })}
          component={VariablePickerField}
          value={entry.variable}
          onChange={(value: unknown) =>
            onVariable(type, typeof value === 'string' ? value : undefined)
          }
          options={options}
          emptyMessage={intl.formatMessage(messages.attributeEmpty)}
          required
          aria-invalid={invalid && entry.variable === undefined}
          disabled={disabled}
          readOnly={readOnly}
          {...createProps}
        />
      )}
      {editor}
    </Surface>
  );
}

type NominationControlProps = CreateFormFieldProps<
  NominationEntry[],
  'div',
  {
    /** The node types that the stage shows, one row each. */
    nodeTypes: readonly string[];
    /** The entries that the prompt was opened with. */
    committed: readonly NominationEntry[];
  }
>;

function NominationControl({
  value,
  onChange,
  nodeTypes,
  committed,
  name,
  disabled = false,
  readOnly = false,
  'aria-invalid': ariaInvalid,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  id,
}: NominationControlProps) {
  const intl = useAppIntl();
  const summaries = useEntityTypes('node');
  const shapeSvgs = useNodeShapeSvgs(
    summaries.flatMap((summary) => shapeAssetIds(summary.customShapes)),
  );
  const entries = value ?? [];
  const latestEntries = useLatest(entries);
  // An entry switched off is remembered, so switching it on again in the same
  // dialog restores its attribute and keeps its id.
  const switchedOff = useRef(new Map<string, NominationEntry>());

  const replaceEntry = (type: string, next: NominationEntry | undefined) => {
    const current = latestEntries();
    const replaced = current.flatMap((entry) => {
      if (entry.type !== type) return [entry];
      return next === undefined ? [] : [next];
    });
    const added = current.some((entry) => entry.type === type);
    onChange?.(added || next === undefined ? replaced : [...replaced, next]);
  };

  const toggle = (type: string, on: boolean) => {
    const existing = latestEntries().find((entry) => entry.type === type);
    if (!on) {
      if (existing !== undefined) switchedOff.current.set(type, existing);
      replaceEntry(type, undefined);
      return;
    }
    if (existing !== undefined) return;
    replaceEntry(
      type,
      switchedOff.current.get(type) ??
        committed.find((entry) => entry.type === type) ?? {
          id: createProtocolObjectId(),
          type,
        },
    );
  };

  const setVariable = (type: string, variable: string | undefined) => {
    const existing = latestEntries().find((entry) => entry.type === type);
    if (existing === undefined) return;
    const { variable: _previous, ...rest } = existing;
    replaceEntry(type, variable === undefined ? rest : { ...rest, variable });
  };

  return (
    <div
      id={id}
      role="group"
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
    >
      {nodeTypes.length === 0 ? (
        <Paragraph emphasis="muted" margin="none">
          {intl.formatMessage(messages.noNodeTypes)}
        </Paragraph>
      ) : (
        <ul className="flex flex-col gap-3">
          {nodeTypes.map((type) => (
            <NominationRow
              key={type}
              type={type}
              summary={summaries.find((summary) => summary.id === type)}
              shapeSvgs={shapeSvgs}
              fieldName={name ?? 'nomination'}
              entry={entries.find((entry) => entry.type === type)}
              committedVariable={
                committed.find((entry) => entry.type === type)?.variable
              }
              invalid={ariaInvalid === true}
              disabled={disabled}
              readOnly={readOnly}
              onToggle={toggle}
              onVariable={setVariable}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export type NominationFieldProps = Readonly<{
  name: string;
  label: string;
  hint?: string;
  /** The node types that the stage shows. */
  nodeTypes: readonly string[];
  /** The value that the prompt was opened with: its saved `highlight` list. */
  committed: unknown;
}>;

/**
 * Which node types a Sociogram prompt lets participants nominate, and the
 * Boolean attribute that records the nomination for each type.
 *
 * Each node type that the stage shows is a row with a switch, and a type that
 * is switched on needs an attribute. The value is the prompt's saved
 * `highlight` list: one entry for each type that is switched on. On a stage
 * that shows one node type, a prompt with no entries opens with that type
 * switched on.
 */
export default function NominationField({
  name,
  label,
  hint,
  nodeTypes,
  committed,
}: NominationFieldProps) {
  const intl = useAppIntl();
  const committedEntries = useStableEntries(asNominationEntries(committed));
  const [seedId] = useState(createProtocolObjectId);

  const initialValue = useMemo(() => {
    if (committedEntries.length > 0) return committedEntries;
    const [only, ...others] = nodeTypes;
    return only !== undefined && others.length === 0
      ? [{ id: seedId, type: only }]
      : [];
  }, [committedEntries, nodeTypes, seedId]);
  const validation = useMemo(
    () => ({
      custom: messageRuleValidation([
        (value) =>
          asNominationEntries(value).every(
            (entry) => entry.variable !== undefined,
          )
            ? undefined
            : intl.formatMessage(messages.attributeRequired),
      ]),
    }),
    [intl],
  );

  return (
    <Field<typeof NominationControl>
      name={name}
      label={label}
      {...(hint === undefined ? {} : { hint })}
      component={NominationControl}
      nodeTypes={nodeTypes}
      committed={committedEntries}
      initialValue={initialValue}
      {...validation}
    />
  );
}
