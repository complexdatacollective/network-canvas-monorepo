import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { getEndpointRules } from '@codaco/protocol-validation/edge-type-rules';

import { codebookRefusalMessage } from '../codebook/compoundFailureCopy.ts';
import { writeRefusal } from '../codebook/writes.ts';
import type { EntityRef } from '../display/codebookLinks.ts';
import type { UsageMeta } from '../display/codebookUsage.ts';
import { quotedNameListValue } from '../naming/quotedNameList.ts';
import type { attempt } from '../state/attempt.ts';
import {
  type CodebookSection,
  stagesAmong,
  typeSectionKey,
} from './codebookSections.ts';

const messages = defineMessages({
  attributeInStages: {
    id: 'protocolBuilder.codebook.error.attributeInStages',
    defaultMessage:
      '{count, plural, one {This attribute is in use and cannot be deleted. Remove it from the stage {stages} first.} other {This attribute is in use and cannot be deleted. Remove it from the stages {stages} first.}}',
    description:
      'Shown in the dialog that asks the researcher to confirm deleting an attribute, when stages use the attribute, so nothing was deleted. stages is the names of the stages, in quotation marks and joined as a list; count is how many there are. A stage is one step of an interview.',
  },
  attributeElsewhere: {
    id: 'protocolBuilder.codebook.error.attributeElsewhere',
    defaultMessage:
      'This attribute is in use and cannot be deleted. Remove it from the places listed under “Used in” first.',
    description:
      'Shown in the dialog that asks the researcher to confirm deleting an attribute, when the codebook itself uses the attribute, so nothing was deleted. “Used in” is a heading in the row of the attribute on the Codebook page.',
  },
  typeInStages: {
    id: 'protocolBuilder.codebook.error.typeInStages',
    defaultMessage:
      '{count, plural, one {This type is in use and cannot be deleted. Remove it from the stage {stages} first.} other {This type is in use and cannot be deleted. Remove it from the stages {stages} first.}}',
    description:
      'Shown in the dialog that asks the researcher to confirm deleting a node type or an edge type, when stages use the type, so nothing was deleted. stages is the names of the stages, in quotation marks and joined as a list; count is how many there are. A stage is one step of an interview.',
  },
  typeInEndpointRules: {
    id: 'protocolBuilder.codebook.error.typeInEndpointRules',
    defaultMessage:
      '{count, plural, one {This node type is used in the allowed connections of the edge type {edgeTypes} and cannot be deleted. Remove it from those connections first.} other {This node type is used in the allowed connections of the edge types {edgeTypes} and cannot be deleted. Remove it from those connections first.}}',
    description:
      'Shown in the dialog that asks the researcher to confirm deleting a node type, when edge types name it in the list of pairs of node types that their edges may connect, so nothing was deleted. edgeTypes is the names of those edge types, in quotation marks and joined as a list; count is how many there are.',
  },
  layoutInStages: {
    id: 'protocolBuilder.codebook.error.layoutInStages',
    defaultMessage:
      '{count, plural, one {This layout is in use and cannot be deleted. Remove it from the stage {stages} first.} other {This layout is in use and cannot be deleted. Remove it from the stages {stages} first.}}',
    description:
      'Shown in the dialog that asks the researcher to confirm deleting a layout, when stages use the layout, so nothing was deleted. A layout is a named set of node positions. stages is the names of the stages, in quotation marks and joined as a list; count is how many there are.',
  },
});

type StagesMessage =
  | typeof messages.attributeInStages
  | typeof messages.typeInStages
  | typeof messages.layoutInStages;

const usedInStages = (message: StagesMessage, usage: readonly UsageMeta[]) => {
  const stages = stagesAmong(usage).map(({ label }) => label);
  return stages.length === 0
    ? undefined
    : createMessageError(message, {
        count: stages.length,
        stages: quotedNameListValue(stages),
      });
};

const typeSectionOf = (
  sections: readonly CodebookSection[],
  subject: EntityRef,
) =>
  sections
    .filter((section) => section.kind === 'type')
    .find(({ key }) => key === typeSectionKey(subject));

/** Why an attribute cannot be deleted, if something uses it. */
export const attributeInUse = (
  sections: readonly CodebookSection[],
  subject: EntityRef,
  attributeId: string,
): string | undefined => {
  const attribute = typeSectionOf(sections, subject)?.attributes.find(
    ({ id }) => id === attributeId,
  );
  if (!attribute?.inUse) return undefined;
  return (
    usedInStages(messages.attributeInStages, attribute.usage) ??
    createMessageError(messages.attributeElsewhere)
  );
};

/** Why a type cannot be deleted, if something uses it. */
export const typeInUse = (
  sections: readonly CodebookSection[],
  subject: Extract<EntityRef, { type: string }>,
  codebook: CurrentProtocol['codebook'],
): string | undefined => {
  const inStages = usedInStages(
    messages.typeInStages,
    typeSectionOf(sections, subject)?.usage ?? [],
  );
  if (inStages !== undefined || subject.entity === 'edge') return inStages;
  const edgeTypes = Object.entries(codebook.edge ?? {})
    .filter(([edgeTypeId]) =>
      getEndpointRules(codebook, edgeTypeId)?.some(
        ({ sourceType, targetType }) =>
          sourceType === subject.type || targetType === subject.type,
      ),
    )
    .map(([, { name }]) => name);
  return edgeTypes.length === 0
    ? undefined
    : createMessageError(messages.typeInEndpointRules, {
        count: edgeTypes.length,
        edgeTypes: quotedNameListValue(edgeTypes),
      });
};

/** Why a layout cannot be deleted, if something uses it. */
export const layoutInUse = (
  sections: readonly CodebookSection[],
  layoutId: string,
): string | undefined => {
  const layout = sections
    .filter((section) => section.kind === 'layouts')
    .flatMap(({ layouts }) => layouts)
    .find(({ id }) => id === layoutId);
  return layout === undefined
    ? undefined
    : usedInStages(messages.layoutInStages, [
        ...layout.setBy,
        ...layout.readBy,
        ...layout.namedByRules,
      ]);
};

type DeletionTag =
  | 'Delete'
  | 'RefactorDeleteEntityType'
  | 'RefactorDeleteVariable';

/**
 * Asks the host to delete something that nothing uses. Resolves to why nothing
 * was deleted, if nothing was: a host may take the references out of the stages
 * instead of refusing, so what is used is not sent to it.
 */
export const deleteUnused = async (
  inUse: () => string | undefined,
  remove: () => ReturnType<typeof attempt<DeletionTag>>,
): Promise<string | undefined> => {
  const used = inUse();
  if (used !== undefined) return used;
  const result = await remove();
  if (result.isSuccess) return undefined;
  // Something may have come into use in the meantime.
  return inUse() ?? codebookRefusalMessage(writeRefusal(result.refusal));
};
