'use client';

import { Plus as AddNodeIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import UINode from '@codaco/fresco-ui/Node';
import {
  defineToolbarChild,
  ToolbarIconButton,
  ToolbarPopover,
} from '@codaco/fresco-ui/SegmentedToolbar';
import type { ComposerForm } from '@codaco/protocol-validation';

import { useVariableLabels } from '../../forms/buildVariableLabels';
import { useValidationNetwork } from '../../forms/useValidationNetwork';
import { useCustomShapeSvgs } from '../../hooks/useCustomShapeSvgs';
import { useStageSelector } from '../../hooks/useStageSelector';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import {
  getValidationContext,
  selectValidationMetadataForVariable,
  validationPropsFor,
} from '../../selectors/forms';
import { resolveNodeShape } from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import PassphraseNotice from '../Anonymisation/PassphraseNotice';
import AddNodeInput from './AddNodeInput';

/** One node entry's add-node tool, as the toolbar offers it. */
export type NodeEntryTool = Readonly<{
  id: string;
  type: string;
  /** The entry's label, resolved: the words on its toolbar button. */
  label: string;
  quickAdd: string;
  form: ComposerForm | undefined;
  /**
   * The name would be stored encrypted and the interview's key is not in
   * force, so the field opens on an explanation instead.
   */
  locked: boolean;
}>;

type NodeEntryAddToolProps = {
  ref?: React.Ref<HTMLButtonElement>;
  entry: NodeEntryTool;
  /**
   * Whether the toolbar offers other node entries, so the button shows a
   * node of its entry's type in place of a plain plus.
   */
  showsNodeType: boolean;
  placeholder: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (name: string) => Promise<boolean>;
  onAddingChange: (adding: boolean) => void;
};

/**
 * The add-node button of one node entry and the name field it opens. The
 * name is checked against the codebook definition of the entry's own quick
 * add variable, and its comparison rules against the other people of the
 * entry's type.
 */
function NodeEntryAddTool({
  ref,
  entry,
  showsNodeType,
  placeholder,
  open,
  onOpenChange,
  onCreate,
  onAddingChange,
}: NodeEntryAddToolProps) {
  const codebook = useSelector(getCodebook);
  const nodeType = codebook.node?.[entry.type];
  const variables = nodeType?.variables ?? {};
  const shapeSvgs = useCustomShapeSvgs();
  const resolve = useResolveLocalizedString();
  // AddNodeInput renders its own input and only needs the validation props,
  // so they come straight from the variable's codebook definition. A variable
  // with no validation rules gives an optional field.
  const validationMetadata = selectValidationMetadataForVariable(
    variables,
    entry.quickAdd,
  );
  const validationProps = validationMetadata
    ? validationPropsFor(validationMetadata, (text) => resolve(text).text)
    : {};

  // A comparison rule on the quick add variable names its target, one of the
  // attributes the entry's form collects, so its errors use the captions the
  // participant read there.
  const variableLabels = useVariableLabels(entry.form?.fields ?? []);
  const baseValidationContext = useStageSelector(getValidationContext);
  const subject = useMemo(
    () => ({ entity: 'node' as const, type: entry.type }),
    [entry.type],
  );
  const quickAddVariables = useMemo(() => [entry.quickAdd], [entry.quickAdd]);
  // A new person, so the rules read only the others' stored answers.
  const { contextFor: validationNetworkFor } = useValidationNetwork(
    baseValidationContext,
    subject,
    quickAddVariables,
    undefined,
  );
  const validationContext: ValidationContext = {
    codebook: baseValidationContext.codebook,
    ...validationNetworkFor(entry.quickAdd),
    stageSubject: subject,
    variableLabels,
  };

  return (
    <ToolbarPopover
      ref={ref}
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <ToolbarIconButton
          aria-label={entry.label}
          aria-pressed={open}
          icon={
            showsNodeType && nodeType !== undefined ? (
              <span aria-hidden className="relative inline-flex">
                <UINode
                  presentational
                  size="xxs"
                  label=""
                  color={nodeType.color ?? 'node-color-seq-1'}
                  shape={resolveNodeShape(nodeType, {}, shapeSvgs)}
                />
                <AddNodeIcon className="absolute inset-0 m-auto size-5" />
              </span>
            ) : (
              <AddNodeIcon />
            )
          }
        />
      }
    >
      {entry.locked ? (
        <PassphraseNotice className="w-72" />
      ) : (
        <AddNodeInput
          placeholder={placeholder}
          targetVariable={entry.quickAdd}
          onCreate={onCreate}
          onAddingChange={onAddingChange}
          validationContext={validationContext}
          {...validationProps}
        />
      )}
    </ToolbarPopover>
  );
}

export default defineToolbarChild(NodeEntryAddTool);
