import {
  ownerDefinitionOf,
  parseDynamicValueName,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import type { ValueEditorProps } from '../../fields/dynamicText/codebookDefinitionSlot.ts';
import {
  type EditorEntity,
  useDynamicTextEnvironment,
} from '../../fields/dynamicText/editorEnvironment.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { focusTextOf } from '../focusTextOf.ts';
import { StoredAttributeEditor } from './StoredAttributeEditor.tsx';

/** The owner and id of the dynamic attribute that text names, if it is one. */
const attributeNamed = (
  valueName: string,
  entities: readonly EditorEntity[],
): Readonly<{ owner: CodebookSubject; id: string }> | undefined => {
  const parsed = parseDynamicValueName(valueName);
  if (parsed?.kind === 'interviewDynamicAttribute') {
    return { owner: { entity: 'interview' }, id: parsed.id };
  }
  if (parsed?.kind !== 'dynamicAttribute') return undefined;
  const entity = entities.find(({ role }) => role === parsed.role);
  if (entity?.entity === 'ego') {
    return { owner: { entity: 'ego' }, id: parsed.id };
  }
  return entity?.type === undefined
    ? undefined
    : { owner: { entity: entity.entity, type: entity.type }, id: parsed.id };
};

/**
 * The dialog that the pill of a dynamic attribute in text opens
 * (`DynamicAttributeEditor` of `CodebookDefinitionSlot`): the editor of the
 * attribute, or, in text that cannot be edited, what its value is.
 */
export function AttributePillDialog({
  anchor,
  open,
  onOpenChange,
  valueName,
}: ValueEditorProps) {
  const { codebook } = useProtocolContext();
  const { entities, editable } = useDynamicTextEnvironment();
  const named = attributeNamed(valueName, entities);
  // An attribute that no longer exists is said by the text itself.
  if (
    named === undefined ||
    readOwnProperty(
      ownerDefinitionOf(codebook, named.owner)?.dynamicAttributes,
      named.id,
    ) === undefined
  ) {
    return null;
  }
  return (
    <StoredAttributeEditor
      open={open}
      onClose={() => onOpenChange(false)}
      owner={named.owner}
      attributeId={named.id}
      readOnly={!editable}
      finalFocus={focusTextOf(anchor)}
    />
  );
}
