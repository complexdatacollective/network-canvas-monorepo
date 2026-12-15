import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { VariableType } from '@codaco/protocol-validation';

import AttributePill from '../../../../fields/AttributePill.tsx';
import { NodeTypeChip } from '../../../../fields/EntityTypePickerField.tsx';
import { asNominationEntries } from '../../../../fields/NominationField.tsx';
import type { RowPreviewProps } from '../../../../form/rowDialog.tsx';
import { variableForSubject } from '../../../../protocol-context.ts';
import { codebookLabel } from '../../../../rules/ruleCodebook.ts';
import { useStageNodeTypes } from '../../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../../state/protocolContext.ts';
import { useEntityTypeNames } from '../../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import {
  HIGHLIGHT_FIELD,
  SociogramPromptPreview,
} from './SociogramPromptFields.tsx';

const messages = defineMessages({
  nominationsLabel: {
    id: 'protocolBuilder.networkCanvas.promptNominationsLabel',
    defaultMessage: 'Records nominations in',
    description:
      "Shown in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor, when the stage shows one node type. It comes before the pill of the Boolean attribute that records which nodes the participant nominates. Records is a verb, and its subject is the prompt. Read by the researcher who designs the protocol.",
  },
  nominationsByTypeLabel: {
    id: 'protocolBuilder.networkCanvas.promptNominationsByTypeLabel',
    defaultMessage: 'Nominates',
    description:
      "Short label shown in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor, when the stage shows several node types. It comes before a list of pairs, each a node type followed by the pill of the Boolean attribute that records which nodes of that type the participant nominates. Nominates is a verb, and the label means that the prompt asks the participant to nominate nodes of each type in the list. Use a short verb form that can stand alone as a label. Read by the researcher who designs the protocol.",
  },
  nominationsDescription: {
    id: 'protocolBuilder.networkCanvas.promptNominationsDescription',
    defaultMessage: 'Records nominations in the attribute {attribute}.',
    description:
      "Read by screen readers in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor, when the stage shows one node type. attribute is the name of the Boolean attribute that records which nodes the participant nominates. The subject of the sentence is the prompt.",
  },
  nominationsForTypeDescription: {
    id: 'protocolBuilder.networkCanvas.promptNominationsForTypeDescription',
    defaultMessage:
      'Records nominations of nodes of type {nodeType} in the attribute {attribute}.',
    description:
      "Read by screen readers in the collapsed row of a Nominate nodes prompt in the prompt list of a Sociogram stage in Architect's stage editor, once for each node type that the participant can nominate, when the stage shows several node types. nodeType is the name of the node type, and attribute is the name of the Boolean attribute that records which nodes of that type the participant nominates. The subject of the sentence is the prompt.",
  },
});

type Nomination = Readonly<{
  type: string;
  attribute: string;
  attributeType: VariableType;
}>;

/**
 * The attribute that a nomination prompt records each node type's nominations
 * in, in the order of the stage's node types. A type that the stage no longer
 * shows, or an attribute that the codebook no longer has, is left out.
 */
function useNominations(item: RowPreviewProps['item']): Nomination[] {
  const protocolContext = useProtocolContext();
  const stageTypes = useStageNodeTypes();
  const entries = asNominationEntries(item[HIGHLIGHT_FIELD]);
  return stageTypes.flatMap((type) => {
    const variableId = entries.find((entry) => entry.type === type)?.variable;
    if (variableId === undefined) return [];
    const variable = variableForSubject(
      protocolContext,
      { entity: 'node', type },
      variableId,
    );
    if (variable === undefined) return [];
    return [
      {
        type,
        attribute: codebookLabel(variable.name, variableId),
        attributeType: variable.type,
      },
    ];
  });
}

const PILL_CLASS = 'h-8';

/**
 * The attributes that a nomination prompt records nominations in, drawn as
 * their pills. On a stage that shows several node types, each pill follows
 * the node type whose nominations it records.
 */
function SociogramPromptNominations({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const names = useEntityTypeNames();
  const severalTypes = useStageNodeTypes().length > 1;
  const nominations = useNominations(item);
  const [only] = nominations;
  if (only === undefined) return null;

  if (!severalTypes) {
    return (
      <span className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-sm">
        <span className="sr-only">
          {intl.formatMessage(messages.nominationsDescription, {
            attribute: only.attribute,
          })}
        </span>
        <span aria-hidden="true" className="text-current/70">
          {intl.formatMessage(messages.nominationsLabel)}
        </span>
        <span aria-hidden="true" className="flex min-w-0">
          <AttributePill
            name={only.attribute}
            type={only.attributeType}
            className={PILL_CLASS}
          />
        </span>
      </span>
    );
  }

  return (
    <span className="mt-2 flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <span aria-hidden="true" className="text-current/70">
        {intl.formatMessage(messages.nominationsByTypeLabel)}
      </span>
      {nominations.map((nomination) => (
        <span
          key={nomination.type}
          className="flex min-w-0 items-center gap-2"
          data-nomination-type={nomination.type}
        >
          <span className="sr-only">
            {intl.formatMessage(messages.nominationsForTypeDescription, {
              nodeType: names.nodeType(nomination.type),
              attribute: nomination.attribute,
            })}
          </span>
          <span aria-hidden="true" className="flex shrink-0">
            <NodeTypeChip typeId={nomination.type} size="xs" />
          </span>
          <span aria-hidden="true" className="flex min-w-0">
            <AttributePill
              name={nomination.attribute}
              type={nomination.attributeType}
              className={PILL_CLASS}
            />
          </span>
        </span>
      ))}
    </span>
  );
}

/**
 * How one sociogram prompt reads in the list when its dialog is closed: its
 * text and the edge types that it creates and displays, followed by the
 * attributes that a nomination prompt records nominations in.
 */
export function SociogramPromptSummary({ item }: RowPreviewProps) {
  return (
    <>
      <SociogramPromptPreview item={item} />
      <SociogramPromptNominations item={item} />
    </>
  );
}
