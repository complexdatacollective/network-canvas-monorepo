import { useEffect, useState } from 'react';

import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  heldTranslations,
  type LocalizedString,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';

import { recordOf } from '../codebook/codebookOwners.ts';
import { CodebookTextField } from '../fields/dynamicText/CodebookTextField.tsx';

export const NAME = testVariableId('name');
const NICKNAME = testId('dynamic attribute/nickname');

type Definition = Readonly<Record<string, unknown>>;

/**
 * The Label of the node type `nodeType`, edited as the node type editor edits
 * it. The type has an attribute, “name”, and a dynamic attribute, “Nickname”,
 * besides those of `dynamicAttributes`.
 */
export function EditedLabel({
  nodeType,
  text,
  conditions = {},
  functions = {},
  dynamicAttributes = {},
  onDefinition,
}: Readonly<{
  nodeType: string;
  text: LocalizedString;
  conditions?: Definition;
  functions?: Definition;
  dynamicAttributes?: Definition;
  /** Told the definition of the type at first, and each time it changes. */
  onDefinition?: (definition: Definition) => void;
}>) {
  const [definition, setDefinition] = useState<Definition>(() => ({
    name: 'Person',
    color: 'node-color-seq-1',
    icon: 'add-a-person',
    shape: { default: 'circle' },
    label: text,
    variables: { [NAME]: { name: 'name', type: 'text' } },
    dynamicAttributes: {
      [NICKNAME]: {
        name: 'Nickname',
        type: 'text',
        value: { value: attributeName('node', NAME) },
      },
      ...dynamicAttributes,
    },
    conditions,
    functions,
  }));
  useEffect(() => {
    onDefinition?.(definition);
  }, [definition, onDefinition]);
  return (
    <div className="max-w-xl">
      <span id="value-label" className="mb-2 block font-semibold">
        Label
      </span>
      <CodebookTextField
        id="value"
        name="value"
        aria-labelledby="value-label"
        nodeType={nodeType}
        ownerDefinition={definition}
        codebook={undefined}
        value={heldTranslations(definition.label)}
        onChange={(next) =>
          setDefinition((current) => ({ ...current, label: next }))
        }
        onDefinitionsChange={(update) =>
          setDefinition((current) => ({
            ...current,
            ...update({
              conditions: recordOf(current.conditions),
              functions: recordOf(current.functions),
            }),
          }))
        }
      />
    </div>
  );
}
