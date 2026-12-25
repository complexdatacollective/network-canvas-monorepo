import { defineMessage, defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor, IntlShape } from '@codaco/app-i18n/messages';

import { MigrationResourceError } from './migration/errors.ts';
import { resourceProblemValues } from './migration/resourceProblem.ts';
import type {
  FUNCTION_DEFINITIONS,
  FunctionKind,
} from './schemas/9/functions.ts';
import { MalformedNetcanvasError } from './utils/malformedNetcanvasError.ts';
import {
  getProtocolFileErrorKind,
  type ProtocolFileErrorKind,
} from './utils/protocolFileErrorKind.ts';

export const protocolFileErrorMessages = defineMessages({
  notArchive: {
    id: 'protocolValidation.file.notArchive',
    defaultMessage:
      "This file isn't a Network Canvas protocol. Check that you chose the right file, and that it finished downloading.",
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: notArchive.',
  },
  missingProtocol: {
    id: 'protocolValidation.file.missingProtocol',
    defaultMessage:
      'This file is missing its protocol, so there is nothing to open. It may have been created by another program, or damaged in transit.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: missingProtocol.',
  },
  damagedJson: {
    id: 'protocolValidation.file.damagedJson',
    defaultMessage:
      "This protocol's contents are damaged and cannot be read. Try a backup, or the copy you originally downloaded.",
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: damagedJson.',
  },
  missingNamedAsset: {
    id: 'protocolValidation.file.missingNamedAsset',
    defaultMessage:
      'This protocol refers to a file that isn\'t included in it: "{assetName}".',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: missingNamedAsset. assetName is an unchanged researcher-authored file name.',
  },
  missingAsset: {
    id: 'protocolValidation.file.missingAsset',
    defaultMessage: "This protocol refers to a file that isn't included in it.",
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: missingAsset.',
  },
  invalidAsset: {
    id: 'protocolValidation.file.invalidAsset',
    defaultMessage:
      "One of this protocol's resources is described in a way this version does not understand, so the protocol cannot be opened.",
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: invalidAsset.',
  },
  inflationLimit: {
    id: 'protocolValidation.file.inflationLimit',
    defaultMessage:
      'This protocol file expands to more data than can be opened safely. It may be corrupt or malicious.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: inflationLimit.',
  },
  newerVersion: {
    id: 'protocolValidation.file.newerVersion',
    defaultMessage:
      'This protocol was made with a newer version of Network Canvas. Update to the latest version to open it.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: newerVersion.',
  },
  cannotUpgrade: {
    id: 'protocolValidation.file.cannotUpgrade',
    defaultMessage:
      'This protocol was made with a version of Network Canvas from which it cannot be migrated. Open it in the version that was used to make it, and save it there first.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: cannotUpgrade.',
  },
  upgradeStepFailed: {
    id: 'protocolValidation.file.upgradeStepFailed',
    defaultMessage:
      'This protocol could not be migrated to the current version. Nothing has been changed on this device.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: upgradeStepFailed.',
  },
  upgradeRefusedContent: {
    id: 'protocolValidation.file.upgradeRefusedContent',
    defaultMessage:
      'This protocol cannot be migrated to the current version, because it contains something that the current version does not accept. In the version of Architect that was used to make the protocol, correct each problem listed, then open the protocol again. Nothing has been changed on this device.',
    description:
      'Shown to a researcher when opening an older protocol, which must be migrated first, is refused because of the protocol’s own content: for example a prompt, an option value or an attribute name left empty. The host lists each problem, with the stage and field or the attribute and option, in English beneath this text. Architect is the app researchers design protocols in; “the version of Architect that was used to make the protocol” is the older release that created the file.',
  },
  resourceMissing: {
    id: 'protocolValidation.file.resourceMissing',
    defaultMessage:
      "{place, select, stage {The stage “{stage}” uses the file “{file}”, which is not included in this protocol.} titledPanel {The side panel “{panel}” on the stage “{stage}” uses the file “{file}”, which is not included in this protocol.} resources {The file “{file}” is listed among the protocol's resources, but it is not included in this protocol.} other {A side panel on the stage “{stage}” uses the file “{file}”, which is not included in this protocol.}} The protocol cannot be migrated to the current version without this file. In the version of Architect that was used to make the protocol, {place, select, resources {add the file again or remove it from the protocol's resources} other {add the file to the protocol's resources or choose another file}}, then open the protocol again. Nothing has been changed on this device.",
    description:
      'It is shown when Architect migrates a protocol made with an older version of Network Canvas, and the migration is refused because the protocol does not include a file that it names: a stage uses a file that is not among the protocol’s resources, or the protocol’s resources list a file that is missing from the protocol file. The file can be a data file (a CSV file or a JSON network file from which a stage adds nodes), an image, an audio recording, a video or a map file. Resources are the files that the protocol contains. Architect is the app in which researchers design protocols; “the version of Architect that was used to make the protocol” is the older release that created the file. Keep the quotation marks around each name. place is stage when the stage itself uses the file, titledPanel for a side panel that has a title, panel for a side panel without one, and resources when no stage uses the file. stage is the name of the stage and panel is the title of the side panel, as the researcher wrote them. file is the name of the file among the protocol’s resources, or the ID by which the stage refers to the file when the protocol has no record of it.',
  },
  dataFileUnreadable: {
    id: 'protocolValidation.file.dataFileUnreadable',
    defaultMessage:
      '{place, select, stage {The stage “{stage}” uses the data file “{file}”, which cannot be read as a CSV file or a JSON network file.} titledPanel {The side panel “{panel}” on the stage “{stage}” uses the data file “{file}”, which cannot be read as a CSV file or a JSON network file.} other {A side panel on the stage “{stage}” uses the data file “{file}”, which cannot be read as a CSV file or a JSON network file.}} The protocol cannot be migrated to the current version until this file can be read. In the version of Architect that was used to make the protocol, replace the file with one that can be read as a CSV file or a JSON network file, then open the protocol again. Nothing has been changed on this device.',
    description:
      'It is shown when Architect migrates a protocol made with an older version of Network Canvas, and the migration is refused because of one of the protocol’s data files. A data file is a CSV file or a JSON network file that the researcher added to the protocol’s resources, from which a Name Generator for Roster Data stage, or a side panel of a stage, adds nodes. Resources are the files that the protocol contains. Architect is the app in which researchers design protocols; “the version of Architect that was used to make the protocol” is the older release that created the file. Keep the quotation marks around each name. place is stage when the stage itself reads the file, titledPanel for a side panel that has a title, and panel for a side panel without one. stage is the name of the stage, panel is the title of the side panel, and file is the name of the data file, all as the researcher wrote them.',
  },
  layoutColumnsShareName: {
    id: 'protocolValidation.file.layoutColumnsShareName',
    defaultMessage:
      '{files, select, one {In the data file “{file}”, {columnCount, plural, one {the column {columns}} other {the columns {columns}}} give positions in two different layout attributes, because “{name}” is the ID of the layout attribute “{idLayout}” and also the name of the layout attribute “{nameLayout}”.} other {{columnCount, plural, one {The column {columns}} other {The columns {columns}}} in the data file “{file}” and {otherColumnCount, plural, one {the column {otherColumns}} other {the columns {otherColumns}}} in the data file “{otherFile}” give positions in two different layout attributes, because “{name}” is the ID of the layout attribute “{idLayout}” and also the name of the layout attribute “{nameLayout}”.}} In the current version, “{name}” cannot refer to two layouts, so the protocol cannot be migrated. In the version of Architect that was used to make the protocol, replace the data file whose columns use the ID of “{idLayout}” with one whose columns use the name of “{idLayout}”, then open the protocol again. Nothing has been changed on this device.',
    description:
      "It is shown when Architect migrates a protocol made with an older version of Network Canvas, and the migration is refused because of one of the protocol’s data files. A data file is a CSV file or a JSON network file that the researcher added to the protocol’s resources, from which a Name Generator for Roster Data stage, or a side panel of a stage, adds nodes. Resources are the files that the protocol contains. Architect is the app in which researchers design protocols; “the version of Architect that was used to make the protocol” is the older release that created the file. Keep the quotation marks around each name. A layout attribute stored the positions of nodes on a canvas, such as a Sociogram; the current version calls it a layout. A column of a data file gives a position in a layout attribute when its heading is the layout attribute's name or ID, or that name or ID followed by “_x” or “_y”. Here one name is the ID of one layout attribute and the name of another. files is one when the columns are in one data file, and two when they are in two. columns and otherColumns are lists of column headings, each in quotation marks; columnCount and otherColumnCount are how many headings each list contains. name, idLayout and nameLayout are names written by the researcher.",
  },
  layoutColumnsGiveSamePosition: {
    id: 'protocolValidation.file.layoutColumnsGiveSamePosition',
    defaultMessage:
      '{axis, select, x {In the data file “{file}”, the columns {columns} all give the x coordinate of the position of a node in the layout attribute “{layout}”.} y {In the data file “{file}”, the columns {columns} all give the y coordinate of the position of a node in the layout attribute “{layout}”.} other {In the data file “{file}”, the columns {columns} all give the position of a node in the layout attribute “{layout}”.}} In the current version, only one column can give each position, so the protocol cannot be migrated. In the version of Architect that was used to make the protocol, replace the data file with one that has only one of these columns, then open the protocol again. Nothing has been changed on this device.',
    description:
      'It is shown when Architect migrates a protocol made with an older version of Network Canvas, and the migration is refused because of one of the protocol’s data files. A data file is a CSV file or a JSON network file that the researcher added to the protocol’s resources, from which a Name Generator for Roster Data stage, or a side panel of a stage, adds nodes. Resources are the files that the protocol contains. Architect is the app in which researchers design protocols; “the version of Architect that was used to make the protocol” is the older release that created the file. Keep the quotation marks around each name. A layout attribute stored the positions of nodes on a canvas, such as a Sociogram; the current version calls it a layout. axis is x or y when the columns give one coordinate of the position, and whole when they give the whole position. columns is a list of column headings, each in quotation marks. file and layout are names written by the researcher.',
  },
  missingVersion: {
    id: 'protocolValidation.file.missingVersion',
    defaultMessage:
      'This file does not say which version of Network Canvas made it, so it cannot be opened.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: missingVersion.',
  },
  invalidBeforeUpgrade: {
    id: 'protocolValidation.file.invalidBeforeUpgrade',
    defaultMessage:
      'This protocol did not pass the checks for the version that it was made with, so it could not be migrated.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: invalidBeforeUpgrade.',
  },
  upgradeFailed: {
    id: 'protocolValidation.file.upgradeFailed',
    defaultMessage:
      'This protocol could not be migrated to the current version.',
    description:
      'Researcher-facing explanation and recovery guidance for a protocol file import failure: upgradeFailed.',
  },
}) satisfies Record<ProtocolFileErrorKind, MessageDescriptor>;

/** Optional UI presenter. The root/CLI API retains its framework-free English behavior. */
export function describeProtocolFileErrorMessage(error: unknown): {
  descriptor: MessageDescriptor;
  values?: Record<string, string | number>;
} | null {
  const kind = getProtocolFileErrorKind(error);
  if (kind === null) return null;
  return {
    descriptor: protocolFileErrorMessages[kind],
    ...(kind === 'missingNamedAsset' &&
      error instanceof MalformedNetcanvasError && {
        values: { assetName: error.assetName ?? '' },
      }),
    ...(error instanceof MigrationResourceError && {
      values: resourceProblemValues(error.problem),
    }),
  };
}

import type { ValidationContradiction } from './schemas/9/variables/validation-contradictions.ts';

export {
  formatMigrationNotes,
  migrationNoteMessages,
} from './migration/noteMessages.ts';

export { validationContradictionMessages } from './schemas/9/variables/contradiction-messages.ts';
import { validationContradictionMessages } from './schemas/9/variables/contradiction-messages.ts';

export function formatValidationContradiction(
  contradiction: ValidationContradiction,
  intl: IntlShape,
  variableNames: readonly string[] = contradiction.variableIds,
): string {
  return intl.formatMessage(
    validationContradictionMessages[contradiction.class],
    {
      variables: intl.formatList([...variableNames]),
    },
  );
}

export const validationRuleMessages = defineMessages({
  required: {
    id: 'protocolValidation.rule.required',
    defaultMessage: 'Required',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  minLength: {
    id: 'protocolValidation.rule.minLength',
    defaultMessage: 'Minimum text length',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  maxLength: {
    id: 'protocolValidation.rule.maxLength',
    defaultMessage: 'Maximum text length',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  email: {
    id: 'protocolValidation.rule.email',
    defaultMessage: 'Must be a valid email address',
    description:
      'Researcher-facing label for a protocol validation rule: the answer to a text question must be an email address. The protocol identifier remains unchanged.',
  },
  pattern: {
    id: 'protocolValidation.rule.pattern',
    defaultMessage: 'Must match a regular expression',
    description:
      'Researcher-facing label for a protocol validation rule: the answer to a text question must match a pattern, written as a regular expression. The protocol identifier remains unchanged.',
  },
  minValue: {
    id: 'protocolValidation.rule.minValue',
    defaultMessage: 'Minimum value',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  maxValue: {
    id: 'protocolValidation.rule.maxValue',
    defaultMessage: 'Maximum value',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  minSelected: {
    id: 'protocolValidation.rule.minSelected',
    defaultMessage: 'Minimum number selected',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  maxSelected: {
    id: 'protocolValidation.rule.maxSelected',
    defaultMessage: 'Maximum number selected',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  unique: {
    id: 'protocolValidation.rule.unique',
    defaultMessage: 'Must be unique',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  differentFrom: {
    id: 'protocolValidation.rule.differentFrom',
    defaultMessage: 'Must have a different value than another attribute',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  sameAs: {
    id: 'protocolValidation.rule.sameAs',
    defaultMessage: 'Must have the same value as another attribute',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  greaterThanVariable: {
    id: 'protocolValidation.rule.greaterThanVariable',
    defaultMessage: 'Greater than another attribute',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  lessThanVariable: {
    id: 'protocolValidation.rule.lessThanVariable',
    defaultMessage: 'Less than another attribute',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  greaterThanOrEqualToVariable: {
    id: 'protocolValidation.rule.greaterThanOrEqualToVariable',
    defaultMessage: 'Greater than or equal to another attribute',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  lessThanOrEqualToVariable: {
    id: 'protocolValidation.rule.lessThanOrEqualToVariable',
    defaultMessage: 'Less than or equal to another attribute',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  additionalAttributes: {
    id: 'protocolValidation.rule.additionalAttributes',
    defaultMessage: 'Fixed attributes',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  parameters: {
    id: 'protocolValidation.rule.parameters',
    defaultMessage: 'Input control settings',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  component: {
    id: 'protocolValidation.rule.component',
    defaultMessage: 'Input control',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
  egoVariable: {
    id: 'protocolValidation.rule.egoVariable',
    defaultMessage: 'Participant indicator',
    description:
      'Researcher-facing label for a protocol validation rule or generation constraint. The protocol identifier remains unchanged.',
  },
});

const isKnownRule = (
  rule: string,
): rule is keyof typeof validationRuleMessages =>
  Object.hasOwn(validationRuleMessages, rule);

/** Unknown extension keys are identifiers, not untranslated UI copy. */
export function formatValidationRule(rule: string, intl: IntlShape): string {
  return isKnownRule(rule)
    ? intl.formatMessage(validationRuleMessages[rule])
    : rule;
}

/** A parameter's localized label, and its placeholder in an empty slot. */
type FunctionParameterMessages = Readonly<{
  label: MessageDescriptor;
  placeholder: MessageDescriptor;
}>;

/** A function's localized name, and those of its parameters, by key. */
type FunctionMessages<K extends FunctionKind> = Readonly<{
  name: MessageDescriptor;
  parameters: Readonly<
    Record<
      (typeof FUNCTION_DEFINITIONS)[K]['parameters'][number]['key'],
      FunctionParameterMessages
    >
  >;
}>;

/**
 * The names of the functions and of their parameters, as Architect shows
 * them, keyed by the keys of `FUNCTION_DEFINITIONS`. Each English name and
 * label is the table's own (a guard test compares them), so the English that
 * problems use is the English of the interface.
 */
export const functionMessages = {
  findAttribute: {
    name: defineMessage({
      id: 'protocolValidation.functions.findAttribute.name',
      defaultMessage: 'Find attribute',
      description:
        'Name of a function that researchers insert into wording in Architect. It shows the answer to the first of a node’s text attributes whose name contains the text that it looks for.',
    }),
    parameters: {
      search: {
        label: defineMessage({
          id: 'protocolValidation.functions.findAttribute.search.label',
          defaultMessage: 'Text to look for',
          description:
            'Label of a parameter of the Find attribute function: the text or the regular expression that it looks for among the names of the attributes of a node.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.findAttribute.search.placeholder',
          defaultMessage: 'text to look for',
          description:
            'Placeholder shown in lower case in the empty parameter of the Find attribute function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  nodeNumber: {
    name: defineMessage({
      id: 'protocolValidation.functions.nodeNumber.name',
      defaultMessage: 'Node number',
      description:
        'Name of a function that researchers insert into wording in Architect. It shows the position of a node among the nodes of its type, in the order in which they were added.',
    }),
    parameters: {},
  },
  numberOfNodes: {
    name: defineMessage({
      id: 'protocolValidation.functions.numberOfNodes.name',
      defaultMessage: 'Number of nodes',
      description:
        'Name of a function that researchers insert into wording in Architect. It shows how many nodes of one type the network contains.',
    }),
    parameters: {
      nodeType: {
        label: defineMessage({
          id: 'protocolValidation.functions.numberOfNodes.nodeType.label',
          defaultMessage: 'Node type',
          description:
            'Label of the parameter of the Number of nodes function: the type of the nodes that it counts.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.numberOfNodes.nodeType.placeholder',
          defaultMessage: 'node type',
          description:
            'Placeholder shown in lower case in the empty parameter of the Number of nodes function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  numberOfEdges: {
    name: defineMessage({
      id: 'protocolValidation.functions.numberOfEdges.name',
      defaultMessage: 'Number of edges',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, sort by, or use as the value of a dynamic attribute. It gives the number of edges that join a node to other nodes.',
    }),
    parameters: {
      edgeType: {
        label: defineMessage({
          id: 'protocolValidation.functions.numberOfEdges.edgeType.label',
          defaultMessage: 'Edge type',
          description:
            'Label of the parameter of the Number of edges function: the type of the edges that it counts.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.numberOfEdges.edgeType.placeholder',
          defaultMessage: 'any type',
          description:
            'Shown in lower case in the parameter of the Number of edges function when no edge type is chosen, and between the brackets of its name in the list of functions. The function then counts the edges of every type.',
        }),
      },
    },
  },
  firstLetters: {
    name: defineMessage({
      id: 'protocolValidation.functions.firstLetters.name',
      defaultMessage: 'First letters',
      description:
        'Name of a function that researchers insert into wording in Architect. It shows the first letters of an answer.',
    }),
    parameters: {
      from: {
        label: defineMessage({
          id: 'protocolValidation.functions.firstLetters.from.textLabel',
          defaultMessage: 'Text',
          description:
            'Label of a parameter of the First letters function: the text that it takes the first letters of, which comes from an attribute, a dynamic attribute or another function.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.firstLetters.from.placeholder',
          defaultMessage: 'text',
          description:
            'Placeholder shown in lower case in the empty text parameter of the First letters function, and between the brackets of its name in the list of functions.',
        }),
      },
      count: {
        label: defineMessage({
          id: 'protocolValidation.functions.firstLetters.count.label',
          defaultMessage: 'How many letters',
          description:
            'Label of a parameter of the First letters function: how many letters of the answer it keeps.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.firstLetters.count.placeholder',
          defaultMessage: 'how many',
          description:
            'Placeholder shown in lower case in the empty number parameter of the First letters function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  initials: {
    name: defineMessage({
      id: 'protocolValidation.functions.initials.name',
      defaultMessage: 'Initials',
      description:
        'Name of a function that researchers insert into wording in Architect. It shows the first letter of each word of an answer.',
    }),
    parameters: {
      from: {
        label: defineMessage({
          id: 'protocolValidation.functions.initials.from.textLabel',
          defaultMessage: 'Text',
          description:
            'Label of the parameter of the Initials function: the text that it takes the initials of, which comes from an attribute, a dynamic attribute or another function.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.initials.from.placeholder',
          defaultMessage: 'text',
          description:
            'Placeholder shown in lower case in the empty parameter of the Initials function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  add: {
    name: defineMessage({
      id: 'protocolValidation.functions.add.name',
      defaultMessage: 'Add',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It gives the sum of two or more numbers.',
    }),
    parameters: {
      values: {
        label: defineMessage({
          id: 'protocolValidation.functions.add.values.label',
          defaultMessage: 'Value',
          description:
            'Label of a parameter of the Add function: one of the numbers that it adds. The function has two or more of these parameters, and each one has this label.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.add.values.placeholder',
          defaultMessage: 'value',
          description:
            'Placeholder shown in lower case in the empty parameter of the Add function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  subtract: {
    name: defineMessage({
      id: 'protocolValidation.functions.subtract.name',
      defaultMessage: 'Subtract',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It subtracts one number from another.',
    }),
    parameters: {
      from: {
        label: defineMessage({
          id: 'protocolValidation.functions.subtract.from.label',
          defaultMessage: 'Subtract from',
          description:
            'Label of a parameter of the Subtract function: the number that the other number is subtracted from.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.subtract.from.placeholder',
          defaultMessage: 'subtract from',
          description:
            'Placeholder shown in lower case in the empty parameter of the Subtract function, and between the brackets of its name in the list of functions.',
        }),
      },
      subtract: {
        label: defineMessage({
          id: 'protocolValidation.functions.subtract.subtract.label',
          defaultMessage: 'Value to subtract',
          description:
            'Label of a parameter of the Subtract function: the number that is subtracted from the other number.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.subtract.subtract.placeholder',
          defaultMessage: 'value to subtract',
          description:
            'Placeholder shown in lower case in the empty parameter of the Subtract function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  multiply: {
    name: defineMessage({
      id: 'protocolValidation.functions.multiply.name',
      defaultMessage: 'Multiply',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It gives the product of two or more numbers.',
    }),
    parameters: {
      values: {
        label: defineMessage({
          id: 'protocolValidation.functions.multiply.values.label',
          defaultMessage: 'Value',
          description:
            'Label of a parameter of the Multiply function: one of the numbers that it multiplies. The function has two or more of these parameters, and each one has this label.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.multiply.values.placeholder',
          defaultMessage: 'value',
          description:
            'Placeholder shown in lower case in the empty parameter of the Multiply function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  divide: {
    name: defineMessage({
      id: 'protocolValidation.functions.divide.name',
      defaultMessage: 'Divide',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It divides one number by another.',
    }),
    parameters: {
      dividend: {
        label: defineMessage({
          id: 'protocolValidation.functions.divide.dividend.label',
          defaultMessage: 'Value to divide',
          description:
            'Label of a parameter of the Divide function: the number that is divided by the other number.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.divide.dividend.placeholder',
          defaultMessage: 'value to divide',
          description:
            'Placeholder shown in lower case in the empty parameter of the Divide function, and between the brackets of its name in the list of functions.',
        }),
      },
      divisor: {
        label: defineMessage({
          id: 'protocolValidation.functions.divide.divisor.label',
          defaultMessage: 'Divide by',
          description:
            'Label of a parameter of the Divide function: the number that the other number is divided by.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.divide.divisor.placeholder',
          defaultMessage: 'divide by',
          description:
            'Placeholder shown in lower case in the empty parameter of the Divide function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  average: {
    name: defineMessage({
      id: 'protocolValidation.functions.average.name',
      defaultMessage: 'Average',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It gives the average (the arithmetic mean) of two or more numbers.',
    }),
    parameters: {
      values: {
        label: defineMessage({
          id: 'protocolValidation.functions.average.values.label',
          defaultMessage: 'Value',
          description:
            'Label of a parameter of the Average function: one of the numbers that it averages. The function has two or more of these parameters, and each one has this label.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.average.values.placeholder',
          defaultMessage: 'value',
          description:
            'Placeholder shown in lower case in the empty parameter of the Average function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  yearsSince: {
    name: defineMessage({
      id: 'protocolValidation.functions.yearsSince.name',
      defaultMessage: 'Years since',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It gives the number of complete years between a date and today, such as the age of a person whose date of birth is known.',
    }),
    parameters: {
      date: {
        label: defineMessage({
          id: 'protocolValidation.functions.yearsSince.date.label',
          defaultMessage: 'Date',
          description:
            'Label of a parameter of the Years since function: the date from which it counts the years.',
        }),
        placeholder: defineMessage({
          id: 'protocolValidation.functions.yearsSince.date.placeholder',
          defaultMessage: 'date',
          description:
            'Placeholder shown in lower case in the empty parameter of the Years since function, and between the brackets of its name in the list of functions.',
        }),
      },
    },
  },
  today: {
    name: defineMessage({
      id: 'protocolValidation.functions.today.name',
      defaultMessage: 'Today’s date',
      description:
        'Name of a function that researchers insert into wording in Architect, compare in a rule, or use as the value of a dynamic attribute. It gives the date of the current day.',
    }),
    parameters: {},
  },
  existingOrder: {
    name: defineMessage({
      id: 'protocolValidation.functions.existingOrder.name',
      defaultMessage: 'Existing order',
      description:
        'Name of a function that researchers choose in Architect as the value by which a list is sorted. It is the order in which the items of the list already are: the order in which the nodes were added to the interview, or the order of the rows in a data file.',
    }),
    parameters: {},
  },
} satisfies { [K in FunctionKind]: FunctionMessages<K> };

/**
 * A function with its parameters, for the list of functions and for a
 * function that cannot be edited: "First letters (text, how many)" or
 * "First letters (nickname, 1)".
 */
export const functionWithParametersMessage = defineMessage({
  id: 'protocolValidation.functions.withParameters',
  defaultMessage: '{function} ({parameters})',
  description:
    'A function followed by its parameters in brackets, as in "First letters (nickname, 1)". function is the name of the function. parameters is the list of its parameters, or of their placeholders, already joined in the language of the interface.',
});
