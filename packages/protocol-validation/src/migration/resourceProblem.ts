import type {
  MigrationMissingFilePlace,
  MigrationResourceProblem,
} from './errors.ts';

/**
 * The kind of protocol file failure (`ProtocolFileErrorKind`) that each
 * problem of a `MigrationResourceError` is.
 */
export const resourceProblemKind = (problem: MigrationResourceProblem) => {
  if (problem.kind === 'missing') return 'resourceMissing';
  if (problem.kind === 'unreadable') return 'dataFileUnreadable';
  if (problem.kind === 'layoutNameClash') return 'layoutColumnsShareName';
  return 'layoutColumnsGiveSamePosition';
};

const quotedList = (texts: readonly string[]) =>
  texts.map((text) => `“${text}”`).join(', ');

const placeValues = (place: MigrationMissingFilePlace) => {
  if (place.kind === 'stage') {
    return { place: 'stage', stage: place.stage, panel: '' };
  }
  if (place.kind === 'resources') {
    return { place: 'resources', stage: '', panel: '' };
  }
  return {
    place: place.panel === '' ? 'panel' : 'titledPanel',
    stage: place.stage,
    panel: place.panel,
  };
};

/**
 * The values of the message that describes a problem of a
 * `MigrationResourceError` (`protocolFileErrorMessages`). A list of columns
 * is given as one value, each column in quotation marks.
 */
export const resourceProblemValues = (
  problem: MigrationResourceProblem,
): Record<string, string | number> => {
  if (problem.kind === 'missing' || problem.kind === 'unreadable') {
    return { ...placeValues(problem.place), file: problem.file };
  }
  if (problem.kind === 'layoutNameClash') {
    const [first, second] = problem.columns;
    return {
      name: problem.name,
      idLayout: problem.idLayout,
      nameLayout: problem.nameLayout,
      files: second === undefined ? 'one' : 'two',
      file: first?.file ?? '',
      columns: quotedList(first?.columns ?? []),
      columnCount: first?.columns.length ?? 0,
      otherFile: second?.file ?? '',
      otherColumns: quotedList(second?.columns ?? []),
      otherColumnCount: second?.columns.length ?? 0,
    };
  }
  return {
    file: problem.file,
    layout: problem.layout,
    axis: problem.axis ?? 'whole',
    columns: quotedList(problem.columns),
  };
};

const columnsPhrase = (count: number, columns: string) =>
  count === 1 ? `the column ${columns}` : `the columns ${columns}`;

/**
 * The English that `protocolFileErrorMessages` gives a problem of a
 * `MigrationResourceError`, for a host that shows English without a message
 * catalog (`describeProtocolFileError`).
 */
export const describeResourceProblemInEnglish = (
  problem: MigrationResourceProblem,
): string => {
  const values = resourceProblemValues(problem);
  const text = (key: string) => String(values[key] ?? '');
  if (problem.kind === 'missing' || problem.kind === 'unreadable') {
    if (values.place === 'resources') {
      return `The file “${text('file')}” is listed among the protocol's resources, but it is not included in this protocol. The protocol cannot be migrated to the current version without this file. In the version of Architect that was used to make the protocol, add the file again or remove it from the protocol's resources, then open the protocol again. Nothing has been changed on this device.`;
    }
    const where =
      values.place === 'stage'
        ? `The stage “${text('stage')}”`
        : values.place === 'titledPanel'
          ? `The side panel “${text('panel')}” on the stage “${text('stage')}”`
          : `A side panel on the stage “${text('stage')}”`;
    return problem.kind === 'missing'
      ? `${where} uses the file “${text('file')}”, which is not included in this protocol. The protocol cannot be migrated to the current version without this file. In the version of Architect that was used to make the protocol, add the file to the protocol's resources or choose another file, then open the protocol again. Nothing has been changed on this device.`
      : `${where} uses the data file “${text('file')}”, which cannot be read as a CSV file or a JSON network file. The protocol cannot be migrated to the current version until this file can be read. In the version of Architect that was used to make the protocol, replace the file with one that can be read as a CSV file or a JSON network file, then open the protocol again. Nothing has been changed on this device.`;
  }
  if (problem.kind === 'layoutNameClash') {
    const because = `because “${text('name')}” is the ID of the layout attribute “${text('idLayout')}” and also the name of the layout attribute “${text('nameLayout')}”`;
    const first =
      values.files === 'one'
        ? `In the data file “${text('file')}”, ${columnsPhrase(Number(values.columnCount), text('columns'))} give positions in two different layout attributes, ${because}.`
        : `${columnsPhrase(Number(values.columnCount), text('columns')).replace(/^t/, 'T')} in the data file “${text('file')}” and ${columnsPhrase(Number(values.otherColumnCount), text('otherColumns'))} in the data file “${text('otherFile')}” give positions in two different layout attributes, ${because}.`;
    return `${first} In the current version, “${text('name')}” cannot refer to two layouts, so the protocol cannot be migrated. In the version of Architect that was used to make the protocol, replace the data file whose columns use the ID of “${text('idLayout')}” with one whose columns use the name of “${text('idLayout')}”, then open the protocol again. Nothing has been changed on this device.`;
  }
  const what =
    values.axis === 'x'
      ? 'the x coordinate of the position'
      : values.axis === 'y'
        ? 'the y coordinate of the position'
        : 'the position';
  return `In the data file “${text('file')}”, the columns ${text('columns')} all give ${what} of a node in the layout attribute “${text('layout')}”. In the current version, only one column can give each position, so the protocol cannot be migrated. In the version of Architect that was used to make the protocol, replace the data file with one that has only one of these columns, then open the protocol again. Nothing has been changed on this device.`;
};
