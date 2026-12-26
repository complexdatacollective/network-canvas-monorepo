import { type ReactNode, useMemo } from 'react';

import { readsDynamicAttribute } from '../../fields/dynamicText/definitionReads.ts';
import {
  DynamicTextEnvironmentContext,
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from '../../fields/dynamicText/editorEnvironment.ts';
import { useEditorEnvironment } from '../../fields/dynamicText/useEditorEnvironment.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import {
  type EditedAttribute,
  ownerRuleSubject,
  ownerValueContext,
} from './ownerValues.ts';

type OwnerEnvironmentProps = Readonly<{
  edited: EditedAttribute;
  /** The conditions and functions that the rules beneath read and change. */
  definitions: TextDefinitions;
  /** Changes them. Absent where there are no rules beneath. */
  writeDefinitions?: (
    update: (current: TextDefinitions) => TextDefinitions,
  ) => void;
  disabled: boolean;
  children: ReactNode;
}>;

/**
 * What the value and the rules of a dynamic attribute read, for the controls
 * beneath that choose them: the controls of conditional text, which read it as
 * they do in a text's editor (`DynamicTextEnvironment`), and the list of values
 * (`ValuePickerField`).
 */
export function OwnerEnvironment({
  edited,
  definitions,
  writeDefinitions,
  disabled,
  children,
}: OwnerEnvironmentProps) {
  const { owner } = edited;
  const editorOwner = useMemo(
    (): EditorOwner => ({
      owner: { kind: 'codebook', ...owner },
      definitions,
      ...(writeDefinitions !== undefined && { writeDefinitions }),
    }),
    [owner, definitions, writeDefinitions],
  );
  return (
    <EditorOwnerContext value={editorOwner}>
      <Environment
        edited={edited}
        definitions={definitions}
        disabled={disabled}
      >
        {children}
      </Environment>
    </EditorOwnerContext>
  );
}

function Environment({
  edited,
  definitions,
  disabled,
  children,
}: Omit<OwnerEnvironmentProps, 'writeDefinitions'>) {
  const { editingLocale } = useEditingLanguage();
  const { codebook, owner, id } = edited;
  const context = useMemo(() => ownerValueContext(edited), [edited]);
  const refuses = useMemo(
    () => readsDynamicAttribute(codebook, owner, id),
    [codebook, owner, id],
  );
  const { environment } = useEditorEnvironment({
    site: {
      context,
      conditions: {
        values: definitions.conditions,
        codebook,
        subject: ownerRuleSubject(owner),
        allowEgoRules: owner.entity === 'ego',
        refuses,
      },
    },
    locale: editingLocale,
    readOnly: false,
    disabled,
  });
  return (
    <DynamicTextEnvironmentContext value={environment}>
      {children}
    </DynamicTextEnvironmentContext>
  );
}
