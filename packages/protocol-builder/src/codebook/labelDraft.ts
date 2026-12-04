import { useMemo } from 'react';

import { interfaceTextShown } from '@codaco/interview/supplied-wording';
import {
  customNodeLabelFromDefault,
  DEFAULT_LABEL,
  DEFAULT_NODE_LABEL_INTERFACE_TEXT,
  isDefaultNodeLabel,
  type LocalizedString,
} from '@codaco/protocol-validation';

import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/**
 * The wording of the default Label in each of the protocol's languages that
 * has some: the protocol's own rewording (the translation table's Messages
 * row), else Network Canvas's wording. What a node type's Label is made from
 * when the researcher starts editing the default.
 */
export function useDefaultNodeLabelWording(): LocalizedString {
  const { interfaceText } = useProtocolContext();
  const localization = useProtocolLocalization();
  return useMemo(() => {
    if (localization === undefined) return {};
    const { group, key } = DEFAULT_NODE_LABEL_INTERFACE_TEXT;
    const shown =
      interfaceTextShown(interfaceText, group, key, localization) ?? {};
    // Only the protocol's languages: what it holds for any other is not
    // shown.
    return Object.fromEntries(
      Object.entries(shown).filter(([locale]) =>
        localization.locales.includes(locale),
      ),
    );
  }, [interfaceText, localization]);
}

/**
 * What the editor of a node type's Label shows and edits, from the node type
 * as it is being edited (`entityDefinition`):
 * - `isDefault`: whether the type uses the default Label;
 * - `entityDefinition`: the type as the editor reads it. While the default
 *   Label is used, its `label` is the default's wording made into the type's
 *   own (`customNodeLabelFromDefault`), and its conditions and functions
 *   include the fixed ones that the default reads, so that the editor shows
 *   the default as it is and the first change makes it the type's own;
 * - `text`: the Label's text in each language.
 */
export type LabelEditing = Readonly<{
  isDefault: boolean;
  entityDefinition: EntityDefinition;
  text: LocalizedString;
}>;

export const labelEditing = (
  entityDefinition: EntityDefinition,
  defaultWording: LocalizedString,
): LabelEditing => {
  if (!isDefaultNodeLabel(entityDefinition)) {
    const label = entityDefinition.label;
    const text: LocalizedString = isRecord(label)
      ? Object.fromEntries(
          Object.entries(label).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      : {};
    return { isDefault: false, entityDefinition, text };
  }
  const custom = customNodeLabelFromDefault(defaultWording);
  return {
    isDefault: true,
    entityDefinition: {
      ...entityDefinition,
      label: custom.label,
      conditions: {
        ...custom.conditions,
        ...recordOf(entityDefinition.conditions),
      },
      functions: {
        ...custom.functions,
        ...recordOf(entityDefinition.functions),
      },
    },
    text: custom.label,
  };
};

/**
 * The node type with its Label's text changed. A change to the default
 * Label makes it the type's own: its text in every language that has some,
 * with the change, and the fixed conditions and functions that it reads.
 */
export const withLabelText = (
  editing: LabelEditing,
  text: LocalizedString,
): EntityDefinition => ({ ...editing.entityDefinition, label: text });

/**
 * The node type with its conditions and functions changed by `update`, as
 * the Label's inline logic and functions change them. A change to the
 * default Label's makes the Label the type's own, as a change to its text
 * does.
 */
export const withLabelDefinitions = (
  editing: LabelEditing,
  update: (current: TextDefinitions) => TextDefinitions,
): EntityDefinition => {
  const { entityDefinition } = editing;
  const next = update({
    conditions: recordOf(entityDefinition.conditions),
    functions: recordOf(entityDefinition.functions),
  });
  return {
    ...entityDefinition,
    conditions: next.conditions,
    functions: next.functions,
  };
};

/**
 * The node type using the default Label again. The conditions and functions
 * that only its own Label read stay until it is saved, which leaves them out
 * (`entityDocumentAsSaved`).
 */
export const withDefaultLabel = (
  entityDefinition: EntityDefinition,
): EntityDefinition => ({ ...entityDefinition, label: DEFAULT_LABEL });
