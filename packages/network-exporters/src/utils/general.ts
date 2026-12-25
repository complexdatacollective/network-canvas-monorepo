import sanitizeFilename from 'sanitize-filename';

import {
  caseProperty,
  type NcEntity,
  entityAttributesProperty,
  sessionProperty,
} from '@codaco/shared-consts';

import type { SessionWithResequencedIDs } from '../input';
import type { ExportFormat } from '../options';

const EXTENSIONS = {
  graphml: '.graphml',
  csv: '.csv',
} as const;

const FORMAT_EXTENSIONS = {
  graphml: EXTENSIONS.graphml,
  adjacencyMatrix: EXTENSIONS.csv,
  edgeList: EXTENSIONS.csv,
  attributeList: EXTENSIONS.csv,
  ego: EXTENSIONS.csv,
} as const satisfies Record<ExportFormat, string>;

/**
 * Provide the appropriate file extension for the export type
 * @param  {string} formatterType one of the `format`s
 * @return {string}
 */
export const getFileExtension = (formatterType: ExportFormat) =>
  FORMAT_EXTENSIONS[formatterType];

/**
 * Generate a filename prefix based on the session in the format:
 * `{caseId}_{sessionId}`
 */
export const getFilePrefix = (session: SessionWithResequencedIDs) =>
  sanitizeFilename(
    `${session.sessionVariables[caseProperty]}_${session.sessionVariables[sessionProperty]}`,
  );

/**
 * Check if an option value is selected in the categorical attribute data.
 * Categorical attributes are stored as arrays of selected option values; an
 * unanswered attribute (null / undefined) has nothing selected.
 *
 * @param attributeData - The categorical attribute value (array of selections)
 * @param optionValue - The option value to check for
 * @returns true if the option is selected, false otherwise
 */
export const isCategoricalOptionSelected = (
  attributeData: unknown,
  optionValue: string | number | boolean,
): boolean =>
  Array.isArray(attributeData) && attributeData.includes(optionValue);

export const getEntityAttributes = (entity: NcEntity) =>
  entity[entityAttributesProperty];
