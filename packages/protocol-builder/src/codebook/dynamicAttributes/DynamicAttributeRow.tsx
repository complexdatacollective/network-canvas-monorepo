import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { type Codebook, ownerDefinitionOf } from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import {
  VariablePill,
  VariablePillDescription,
} from '../../fields/VariablePill.tsx';
import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import type { CodebookSubject } from '../../protocol-context.ts';
import type { DynamicAttributeEntry } from '../dynamicAttributeEntries.ts';
import { DefinitionSummary } from './DefinitionValue.tsx';
import { definitionSummary } from './describeDefinition.ts';

/**
 * One dynamic attribute in a list: its pill, in the colour and mark of its
 * type, with what its value is beside it, in one line (`DefinitionSummary`),
 * which is cut short on screen and read in full by a screen reader. Its
 * description is under both, and the row's buttons (`actions`) after them.
 */
export function DynamicAttributeRow({
  attribute,
  owner,
  codebook,
  actions,
}: Readonly<{
  attribute: DynamicAttributeEntry;
  owner: CodebookSubject;
  /** The codebook, with the owner as it is being edited. */
  codebook: Readonly<Codebook>;
  actions?: ReactNode;
}>) {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const definition = readOwnProperty(
    ownerDefinitionOf(codebook, owner)?.dynamicAttributes,
    attribute.id,
  );
  const context = { codebook, owner, localization };
  const summary =
    definition === undefined
      ? undefined
      : definitionSummary(intl, definition, context);
  return (
    <div className="border-outline flex min-w-0 flex-wrap items-center gap-3 rounded border px-4 py-2">
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex max-w-full min-w-0">
            <VariablePill
              name={attribute.name}
              kind={attribute.type}
              dynamic
              describeKind
              size="md"
            />
          </span>
          {definition !== undefined && summary !== undefined && (
            <span title={summary} className="min-w-0 flex-1 truncate text-sm">
              <DefinitionSummary definition={definition} context={context} />
            </span>
          )}
        </div>
        {attribute.description !== undefined && (
          <VariablePillDescription>
            {attribute.description}
          </VariablePillDescription>
        )}
      </div>
      {actions}
    </div>
  );
}
