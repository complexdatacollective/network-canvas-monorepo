import type { SchemaVersion } from '../schemas/index.ts';
import type { ProtocolValidationIssue } from '../validation/validate-protocol.ts';
import type { RefusedContentProblem } from './refusedContent.ts';

export class MigrationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'MigrationError';
  }
}

export class MigrationNotPossibleError extends MigrationError {
  constructor(from: number, to: number) {
    super(`Migration to this version is not possible (${from} -> ${to}).`);
    this.name = 'MigrationNotPossibleError';
  }
}

export class VersionMismatchError extends MigrationError {
  constructor(from: number, to: number) {
    super(
      `Nonsensical migration path (${from} -> ${to}). Source version must be lower than target version.`,
    );
    this.name = 'VersionMismatchError';
  }
}

export class MigrationStepError extends MigrationError {
  constructor(version: number, options?: { cause?: unknown }) {
    super(`Migration step failed at version ${version}.`, options);
    this.name = 'MigrationStepError';
  }
}

/**
 * A migration ran and returned a document that does not satisfy the schema it
 * targeted.
 *
 * Separate from `ValidationError`, which the same function throws when the
 * *researcher's* document fails the checks for its own version. The two read
 * identically at the throw site and mean opposite things: one is a fact about
 * the file, the other is a migration that produced garbage. A host that cannot
 * tell them apart either reports every old protocol as a bug, or — worse —
 * reports none of its own broken migrations.
 *
 * `issues` names each place that failed in the migrated document. When every
 * one of them is content the migration copies from the protocol and may not
 * invent, the more specific `MigrationContentRefusedError` is thrown instead.
 */
export class MigrationResultInvalidError extends MigrationError {
  readonly targetVersion: number;
  /**
   * Why the result is refused, where the schema said: each issue, so a host
   * can explain one it has words for, such as two options that read the same.
   */
  readonly issues: readonly ProtocolValidationIssue[];

  constructor(
    message: string,
    targetVersion: number,
    issues: readonly ProtocolValidationIssue[] = [],
  ) {
    super(message);
    this.name = 'MigrationResultInvalidError';
    this.targetVersion = targetVersion;
    this.issues = issues;
  }
}

/**
 * The migrated document is invalid only because the protocol left empty
 * content that the target schema requires and a migration may not invent: a
 * prompt or question, an ordinal or categorical option's value, or a node
 * type, edge type or attribute name (see `findRefusedContent` for how that is
 * decided).
 *
 * A fact about the researcher's file, not a fault in the migration: they
 * correct it in the version of Architect that made the protocol, then open it
 * again. `problems` says where each one is, in words they can follow there.
 * Still a `MigrationResultInvalidError`, with the same `issues`.
 */
export class MigrationContentRefusedError extends MigrationResultInvalidError {
  readonly problems: readonly RefusedContentProblem[];

  constructor(
    message: string,
    targetVersion: number,
    issues: readonly ProtocolValidationIssue[],
    problems: readonly RefusedContentProblem[],
  ) {
    super(message, targetVersion, issues);
    this.name = 'MigrationContentRefusedError';
    this.problems = problems;
  }
}

/**
 * Where a stage uses the file that a `MigrationResourceError` is about: the
 * stage itself, or one of its side panels, which is named by its title (`''`
 * when it has none).
 */
export type MigrationResourcePlace =
  | Readonly<{ kind: 'stage'; stage: string }>
  | Readonly<{ kind: 'panel'; stage: string; panel: string }>;

/**
 * Where the file that a `missing` problem is about is named: by a stage or
 * one of its side panels (`MigrationResourcePlace`), or only in the protocol's
 * resources (`resources`), when no stage uses it.
 */
export type MigrationMissingFilePlace =
  | MigrationResourcePlace
  | Readonly<{ kind: 'resources' }>;

/**
 * Why the 8→9 migration refuses a protocol because of one of its resources.
 *
 * - `missing`: the protocol does not include a file that it names: a data
 *   file, or an image, an audio recording, a video or a map file. Either a
 *   stage or side panel uses a file that is not among the protocol's
 *   resources, or the protocol's resources list a file that the host does not
 *   have, such as a file that is not in the `.netcanvas` archive. `place` is
 *   the first stage or side panel that uses it, or `resources` when none
 *   does.
 * - `unreadable`: it reads a data file that cannot be read as a CSV file or a
 *   JSON network.
 * - `layoutNameClash`: headings of the protocol's data files give positions in
 *   two different layout attributes of one node type through one name: `name`
 *   is the ID of one of them and the name of the other. A node type gives a
 *   name to one layout only, so one name cannot mean both. `columns` are the
 *   headings that read the name, by file: one file, or the two files that
 *   read it differently.
 * - `layoutPositionClash`: two headings of one data file give the same
 *   position, or the same coordinate (`axis`) of it, in one layout attribute
 *   (`layout`, its name).
 *
 * `file` is the name of the file among the protocol's resources.
 */
export type MigrationResourceProblem =
  | Readonly<{
      kind: 'missing';
      file: string;
      place: MigrationMissingFilePlace;
    }>
  | Readonly<{
      kind: 'unreadable';
      file: string;
      place: MigrationResourcePlace;
    }>
  | Readonly<{
      kind: 'layoutNameClash';
      name: string;
      /** The name of the layout attribute whose ID is `name`. */
      idLayout: string;
      /** The name of the layout attribute whose name is `name`. */
      nameLayout: string;
      columns: readonly Readonly<{
        file: string;
        columns: readonly string[];
      }>[];
    }>
  | Readonly<{
      kind: 'layoutPositionClash';
      file: string;
      layout: string;
      axis?: 'x' | 'y';
      columns: readonly string[];
    }>;

const quoted = (texts: readonly string[]) =>
  texts.map((text) => JSON.stringify(text)).join(', ');

const placeOf = (place: MigrationResourcePlace) =>
  place.kind === 'stage'
    ? `the stage ${JSON.stringify(place.stage)}`
    : place.panel === ''
      ? `a side panel of the stage ${JSON.stringify(place.stage)}`
      : `the side panel ${JSON.stringify(place.panel)} of the stage ${JSON.stringify(place.stage)}`;

const describeResourceProblem = (problem: MigrationResourceProblem): string => {
  if (problem.kind === 'missing') {
    return problem.place.kind === 'resources'
      ? `The file ${JSON.stringify(problem.file)} is listed among the protocol's resources, but it is not included in the protocol.`
      : `The file ${JSON.stringify(problem.file)}, which ${placeOf(problem.place)} uses, is not included in the protocol.`;
  }
  if (problem.kind === 'unreadable') {
    return `The data file ${JSON.stringify(problem.file)}, which ${placeOf(problem.place)} uses, cannot be read as a CSV file or a JSON network file.`;
  }
  if (problem.kind === 'layoutNameClash') {
    return `The name ${JSON.stringify(problem.name)} is the ID of the layout attribute ${JSON.stringify(problem.idLayout)} and the name of the layout attribute ${JSON.stringify(problem.nameLayout)}, and columns of data files give positions in both of them by that name: ${problem.columns
      .map(
        ({ file, columns }) => `${quoted(columns)} in ${JSON.stringify(file)}`,
      )
      .join('; ')}.`;
  }
  return `The columns ${quoted(problem.columns)} of the data file ${JSON.stringify(problem.file)} all give the ${problem.axis === undefined ? 'position' : `${problem.axis} coordinate`} of a node in the layout attribute ${JSON.stringify(problem.layout)}.`;
};

/**
 * The 8→9 migration refuses the protocol because of one of its resources
 * (`problem`). A fact about the researcher's file, not a fault in the
 * migration: they correct it in the version of Architect that made the
 * protocol, then open it again. `MigrationChain` passes it on as it is, rather
 * than as a `MigrationStepError`.
 */
export class MigrationResourceError extends MigrationError {
  readonly problem: MigrationResourceProblem;

  constructor(problem: MigrationResourceProblem) {
    super(
      `The protocol cannot be migrated to schema 9. ${describeResourceProblem(problem)}`,
    );
    this.name = 'MigrationResourceError';
    this.problem = problem;
  }
}

export class SchemaVersionDetectionError extends MigrationError {
  constructor() {
    super('Unable to detect schema version from document');
    this.name = 'SchemaVersionDetectionError';
  }
}

export class ValidationError extends MigrationError {
  constructor(message: string, version?: SchemaVersion) {
    super(
      version
        ? `Validation failed for version ${version}: ${message}`
        : `Validation failed: ${message}`,
    );
    this.name = 'ValidationError';
  }
}
