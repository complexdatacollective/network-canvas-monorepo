import { Redacted } from 'effect';
import { isEqual } from 'es-toolkit';
import { useCallback, useEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  matchColumnsToVariables,
  type Variables,
} from '@codaco/protocol-validation';

import type {
  RowSaveContext,
  RowSaveOutcome,
  RowValues,
} from '../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import { variablesForSubject } from '../../protocol-context.ts';
import { useResourceClient } from '../../resources/client.tsx';
import { useStageSubject } from '../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useLatest } from '../../state/useLatest.ts';
import { COLUMN_MAPPING, DATA_SOURCE } from './sections/rosterColumns.ts';

/** One column of a data file and the attribute that it is stored in. */
type ColumnMappingEntry = { column: string; variable: string };

/** The data source of a side panel that lists the interview's own network. */
const INTERVIEW_NETWORK = 'existing';

const messages = defineMessages({
  panelFileUnreadable: {
    id: 'protocolBuilder.nodePanels.fileUnreadable',
    defaultMessage:
      'The data file could not be read, so its columns could not be matched to attributes. Try saving the panel again, or choose another data file.',
    description:
      'Refusal shown above the fields of the side-panel dialog when the panel’s data file could not be read as the panel was saved. The columns of the file are matched to the attributes of the stage’s node type when a panel is saved, and that cannot be done without reading the file.',
  },
});

const unencryptedVariables = (variables: Readonly<Variables>) =>
  Object.fromEntries(
    Object.entries(variables).flatMap(([id, variable]) =>
      variable.encrypted === true ? [] : [[id, { name: variable.name }]],
    ),
  );

/**
 * The mapping that a data file gets automatically: each column whose heading
 * is the id or the name of an attribute of the node type is stored in that
 * attribute (`matchColumnsToVariables`), and every other column is not
 * stored. Encrypted attributes are left out, because a data file is stored in
 * the protocol without encryption and validation refuses a column mapped to
 * one. In the order of `columns`.
 */
export const automaticColumnMapping = (
  columns: readonly string[],
  variables: Readonly<Variables>,
): ColumnMappingEntry[] => {
  const matched = matchColumnsToVariables(
    columns,
    unencryptedVariables(variables),
  );
  return columns.flatMap((column) => {
    const variable = Object.hasOwn(matched, column)
      ? matched[column]
      : undefined;
    return variable === undefined ? [] : [{ column, variable }];
  });
};

/**
 * Whether a stored mapping can belong to this data file and node type: every
 * entry names a column that the file has and an unencrypted attribute of the
 * type. A mapping that names a column the file does not have was made for
 * another file, and one that names an attribute the type does not have was
 * made for another type.
 *
 * Read from the stage itself, so a mapping left behind by a change that this
 * editor did not see — a stage saved before the new file had been read, an
 * undo, or another editor — is still found.
 */
export const mappingFits = (
  mapping: unknown,
  columns: readonly string[],
  variables: Readonly<Variables>,
): boolean => {
  if (!Array.isArray(mapping)) return false;
  const attributes = unencryptedVariables(variables);
  return mapping.every(
    (entry: unknown) =>
      typeof entry === 'object' &&
      entry !== null &&
      'column' in entry &&
      'variable' in entry &&
      typeof entry.column === 'string' &&
      typeof entry.variable === 'string' &&
      columns.includes(entry.column) &&
      Object.hasOwn(attributes, entry.variable),
  );
};

const resourceIdOf = (dataSource: unknown): string | undefined =>
  typeof dataSource === 'string' && dataSource !== '' ? dataSource : undefined;

/**
 * Keeps a roster stage's `columnMapping` in step with its data file and node
 * type, with no control of its own.
 *
 * When the researcher chooses another data file or another node type, the
 * mapping is written afresh from the file's columns once the file has been
 * read (`automaticColumnMapping`). A stage whose mapping does not fit its data
 * file and node type (`mappingFits`), including a stage that has no mapping,
 * gets one the same way. Otherwise the mapping that the stage has is kept, so
 * opening a stage never rewrites a mapping that fits.
 *
 * `columns` are the headings of the stage's data file as `useRosterColumns`
 * reads them: `undefined` until the file that the stage names now has been
 * read, and while it cannot be read.
 */
export function useAutomaticColumnMapping(
  columns: readonly string[] | undefined,
): void {
  const { readOnly, applyOwnCommands, storeApi } = useStageEditorForm();
  const resourceId = resourceIdOf(useStageValue(DATA_SOURCE));
  const mapping = useStageValue(COLUMN_MAPPING);
  const subject = useStageSubject('node');
  const subjectType =
    subject !== undefined && subject.entity !== 'ego'
      ? subject.type
      : undefined;
  const protocolContext = useProtocolContext();

  // What the mapping was last made for. A change to either is the
  // researcher's choice of another file or type, which the mapping follows
  // once the new file's columns are known.
  const basis = useRef({ resourceId, type: subjectType });
  const remap = useRef(false);

  useEffect(() => {
    if (
      basis.current.resourceId !== resourceId ||
      basis.current.type !== subjectType
    ) {
      basis.current = { resourceId, type: subjectType };
      remap.current = true;
    }
    if (
      readOnly ||
      resourceId === undefined ||
      subject === undefined ||
      columns === undefined
    ) {
      return;
    }
    const variables = variablesForSubject(protocolContext, subject);
    if (!remap.current && mappingFits(mapping, columns, variables)) return;
    remap.current = false;

    const next = automaticColumnMapping(columns, variables);
    if (isEqual(next, mapping)) return;
    // The document, and the form over it: a change of node type clears the
    // old mapping in the form (`useResetStageOnSubjectChange`), and a cleared
    // path in the form outweighs the document when the stage is saved.
    applyOwnCommands([{ op: 'set', key: COLUMN_MAPPING, value: next }]);
    storeApi.getState().setFieldValue(COLUMN_MAPPING, next);
  }, [
    applyOwnCommands,
    columns,
    mapping,
    protocolContext,
    readOnly,
    resourceId,
    storeApi,
    subject,
    subjectType,
  ]);
}

/**
 * The `beforeSave` of a side-panel row: the panel with its mapping settled.
 * None for a panel that lists the interview's own network, which the schema
 * refuses one for; the panel's own mapping while it reads the file it was
 * opened on; and a new automatic mapping (`automaticColumnMapping`) when the
 * researcher has chosen another file, or the panel has no mapping yet.
 *
 * The file's columns are read through the resource gateway when the panel is
 * saved. A file that cannot be read refuses the save, because a mapping made
 * without the file's columns would store none of them, and the panel would
 * keep that mapping for as long as it reads the same file.
 *
 * Stable: the function reads the protocol and the stage's node type when it is
 * called, so a row list configured with it keeps one identity.
 */
export function usePanelColumnMapping(): (
  row: RowValues,
  context: RowSaveContext,
) => Promise<RowSaveOutcome> {
  const intl = useAppIntl();
  const resources = useResourceClient();
  const subject = useStageSubject('node');
  const protocolContext = useProtocolContext();
  const latest = useLatest({ intl, resources, subject, protocolContext });

  return useCallback(
    async (row, { openedOn }) => {
      const { [COLUMN_MAPPING]: mapping, ...withoutMapping } = row;
      const resourceId = resourceIdOf(row[DATA_SOURCE]);
      if (resourceId === undefined || resourceId === INTERVIEW_NETWORK) {
        return { row: withoutMapping };
      }
      if (resourceId === openedOn[DATA_SOURCE] && Array.isArray(mapping)) {
        return { row };
      }

      const current = latest();
      if (current.subject === undefined) return { row };
      const inspected = await current.resources.inspect(resourceId);
      if (inspected.status !== 'ok') {
        return {
          refused: {
            formErrors: [
              current.intl.formatMessage(messages.panelFileUnreadable),
            ],
          },
        };
      }
      // A file that was read and names no attribute has no columns to map.
      const columns =
        inspected.data.variableNames === undefined
          ? []
          : Redacted.value(inspected.data.variableNames);
      return {
        row: {
          ...withoutMapping,
          [COLUMN_MAPPING]: automaticColumnMapping(
            columns,
            variablesForSubject(current.protocolContext, current.subject),
          ),
        },
      };
    },
    [latest],
  );
}
