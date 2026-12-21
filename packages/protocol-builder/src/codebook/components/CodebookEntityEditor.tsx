import { isEqual } from 'es-toolkit';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  defineMessages,
  formatMessageError,
  isolateDirection,
} from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog, { type DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ColorPickerField, {
  type ColorSwatchOption,
} from '@codaco/fresco-ui/form/fields/ColorPicker';
import IconPicker from '@codaco/fresco-ui/form/fields/IconPicker';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { focusFirstError } from '@codaco/fresco-ui/form/utils/focusFirstError';
import { isInterviewerIconName } from '@codaco/fresco-ui/Icon';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  canonicalize,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  EdgeColorSequence,
  NodeColorSequence,
  type NodeShapeReference,
  LABEL_DEFINITION_KEY,
} from '@codaco/protocol-validation';
import {
  CodebookNameSchema,
  normalizeCodebookName,
  normalizeForComparison,
} from '@codaco/shared-consts';

import AllowedConnectionsField, {
  type ConnectionNodeType,
} from '../../fields/AllowedConnectionsField.tsx';
import NodeShapeField from '../../fields/NodeShapeField.tsx';
import { useDiscardDraftGuard } from '../../form/discardDraftGuard.ts';
import {
  codebookDefinitionProblems,
  namedCodebookDefinitionProblem,
} from '../../localization/dynamicAttributeProblems.ts';
import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import type { CodebookSubject } from '../../protocol-context.ts';
import {
  ResourceClientProvider,
  useStagedResources,
} from '../../resources/client.tsx';
import { useDialogUploadCheckpoint } from '../../resources/useDialogUploadCheckpoint.ts';
import type { ResourcePromotion } from '../../state/hooks.ts';
import { useStagedCodebookStore } from '../../state/stagedCodebook.ts';
import { codebookEditingMessages } from '../codebookMessages.ts';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';
import {
  customShapeForAsset,
  customShapesIssue,
  customShapeUsage,
  type CustomShapes,
  defaultShapeIssue,
  isNodeShapeReference,
  mappedShapesIssue,
  readCustomShapes,
} from '../customShapes.ts';
import {
  type ConnectionRow,
  connectionRows,
  EDGE_TYPE_RULE_KEYS,
  incompleteConnectionRows,
  isDirectedDraft,
  repeatedConnectionRows,
  withConnectionRows,
  withDirection,
} from '../edgeTypeDraft.ts';
import type { StageUsingEdgeType } from '../edgeTypeStages.ts';
import {
  documentForNewEntity,
  documentWithEntityProperties,
  draftRefusalMessage,
  entityDocumentAsSaved,
  entityPropertiesAbsentFrom,
  InvalidCodebookDraftError,
  type CodebookEntityDraft,
} from '../editing.ts';
import { useCodebookDefinitionSections } from '../labelSectionSlot.ts';
import {
  shapeMappingDraft,
  shapeMappingIssue,
  shapeMappingVariables,
  type ShapeMappingDraft,
} from '../shapeMapping.ts';
import type { CodebookWriteOutcome } from '../writes.ts';
import NodeShapeMappingFields from './NodeShapeMappingFields.tsx';

const codebookEntityMessages = defineMessages({
  nameRequired: {
    id: 'protocolBuilder.codebookEntity.nameRequired',
    defaultMessage: 'Enter a type name.',
    description:
      'Refusal shown under the name field of the entity editor when the researcher has left it empty.',
  },
  nameInvalid: {
    id: 'protocolBuilder.codebookEntity.nameInvalid',
    defaultMessage:
      '{entity, select, node {A node type name cannot contain line breaks, tabs or other control characters.} edge {An edge type name cannot contain line breaks, tabs or other control characters.} other {An ego definition name cannot contain line breaks, tabs or other control characters.}}',
    description:
      'Refusal shown under the name field when the name holds a character that cannot be stored in a name, such as a line break or a tab. entity is node, edge or ego. Names may otherwise be written in any language or script, with spaces and punctuation.',
  },
  nameTaken: {
    id: 'protocolBuilder.codebookEntity.nameTaken',
    defaultMessage: 'A type named "{name}" already exists.',
    description:
      'Refusal shown under the name field when another entity type in this protocol already has that name. name is what the researcher typed.',
  },
  colorRequired: {
    id: 'protocolBuilder.codebookEntity.colorRequired',
    defaultMessage: 'Choose a color.',
    description:
      'Refusal shown under the colour field of the entity editor when the researcher has chosen none.',
  },
  shapeRequired: {
    id: 'protocolBuilder.codebookEntity.shapeRequired',
    defaultMessage: 'Choose a default shape.',
    description:
      'Refusal shown under the shape field of the node type editor when the researcher has chosen none.',
  },
  iconRequired: {
    id: 'protocolBuilder.codebookEntity.iconRequired',
    defaultMessage: 'Choose an icon.',
    description:
      'Refusal shown under the icon field of the node type editor when the researcher has chosen no icon.',
  },
  iconUnsupported: {
    id: 'protocolBuilder.codebookEntity.iconUnsupported',
    defaultMessage: 'Choose an icon supported by Network Canvas.',
    description:
      'Refusal shown under the icon field when the icon this type already carries is not one the interview can draw. "Network Canvas" is the product name and stays as it is.',
  },
  nameLabel: {
    id: 'protocolBuilder.codebookEntity.nameLabel',
    defaultMessage:
      '{entity, select, node {Node type name} other {Edge type name}}',
    description:
      'Label of the field holding the researcher’s own name for this entity type. entity is node or edge; the ego has no type name.',
  },
  nameHint: {
    id: 'protocolBuilder.codebookEntity.nameHint',
    defaultMessage:
      '{entity, select, node {This name identifies the node type in the codebook and exported data. Some examples might be "Person", "Place", or "Organization".} edge {This name identifies the edge type in the codebook and exported data. Some examples might be "Friends" or "Colleagues".} other {This name identifies the ego definition in the codebook and exported data.}}',
    description:
      'Guidance under the name field, saying where the name is read back and giving example type names. entity is node, edge or ego. The codebook is the protocol’s definition of what an interview records; exported data is the file a researcher analyses afterwards. The quoted examples are sample type names: translate them into natural type names in your language. Spaces, accented letters and any script are allowed in a type name.',
  },
  namePlaceholder: {
    id: 'protocolBuilder.codebookEntity.namePlaceholder',
    defaultMessage:
      '{entity, select, node {Enter a name for this node type...} other {Enter a name for this edge type...}}',
    description:
      'Placeholder in the empty name field of the entity editor. entity is node or edge; the ego has no type name.',
  },
  colorLabel: {
    id: 'protocolBuilder.codebookEntity.colorLabel',
    defaultMessage: '{entity, select, node {Node color} other {Edge color}}',
    description:
      'Label of the field choosing the colour this entity type is drawn in. entity is node or edge; the ego has no colour.',
  },
  colorHint: {
    id: 'protocolBuilder.codebookEntity.colorHint',
    defaultMessage:
      '{entity, select, node {Choose a color for this node type.} edge {Choose a color for this edge type.} other {Choose a color for this ego definition.}}',
    description:
      'Guidance under the colour field. entity is node, edge or ego.',
  },
  colorOutsidePalette: {
    id: 'protocolBuilder.codebookEntity.colorOutsidePalette',
    defaultMessage: 'Current color ({color})',
    description:
      'Name of the extra swatch offered when the entity type is already stored with a colour this protocol’s palette does not contain, so the researcher can see and keep what it has. color is the stored reference.',
  },
  shapeLabel: {
    id: 'protocolBuilder.codebookEntity.shapeLabel',
    defaultMessage: 'Shape',
    description:
      'Label of the field choosing the shape a node type is drawn as when nothing overrides it.',
  },
  shapeHint: {
    id: 'protocolBuilder.codebookEntity.shapeHint',
    defaultMessage: 'Choose a default shape for this node type.',
    description:
      'Guidance under the shape field. A node is a member of the interview network.',
  },
  iconLabel: {
    id: 'protocolBuilder.codebookEntity.iconLabel',
    defaultMessage: 'Icon',
    description:
      'Label of the field naming the icon shown on the buttons an interview offers for creating this node type.',
  },
  iconHint: {
    id: 'protocolBuilder.codebookEntity.iconHint',
    defaultMessage:
      'Choose the icon shown by interfaces that create this type.',
    description:
      'Guidance under the icon field, which offers the icons to choose from. An interface is one kind of interview step.',
  },
  identitySectionTitle: {
    id: 'protocolBuilder.codebookEntity.identitySectionTitle',
    defaultMessage: 'Type identity',
    description:
      'Heading of the group of the entity editor holding the name this type is known by.',
  },
  identitySectionDescription: {
    id: 'protocolBuilder.codebookEntity.identitySectionDescription',
    defaultMessage: 'Name this type for the codebook and exported data.',
    description:
      'Description of the identity group of the entity editor. The codebook is the protocol’s definition of what an interview records; exported data is the file a researcher analyses afterwards.',
  },
  colorSectionTitle: {
    id: 'protocolBuilder.codebookEntity.colorSectionTitle',
    defaultMessage: 'Type color',
    description:
      'Heading of the group of the edge type editor holding the colour this type is drawn in.',
  },
  appearanceSectionTitle: {
    id: 'protocolBuilder.codebookEntity.appearanceSectionTitle',
    defaultMessage: 'Node appearance',
    description:
      'Heading of the group of the node type editor holding how a node of this type is drawn. A node is a member of the interview network.',
  },
  appearanceSectionDescription: {
    id: 'protocolBuilder.codebookEntity.appearanceSectionDescription',
    defaultMessage:
      'Choose a default shape and optionally map shapes from an attribute.',
    description:
      'Description of the appearance group of the node type editor, saying that the shape a node is drawn as can also follow one of its attributes.',
  },
  shapeImageUnavailable: {
    id: 'protocolBuilder.codebookEntity.shapeImageUnavailable',
    defaultMessage:
      'The image for the shape "{name}" is no longer available. Delete this shape and add it again.',
    description:
      'Refusal shown under the shape field of the node type editor when saving fails because the SVG image one custom shape is drawn from can no longer be kept with the protocol. name is the name the researcher gave that shape.',
  },
  imageUnavailable: {
    id: 'protocolBuilder.codebookEntity.imageUnavailable',
    defaultMessage:
      'An image added to this node type is no longer available. Delete the shape that uses it, then add the shape again.',
    description:
      'Refusal shown under the shape field of the node type editor when saving fails because an SVG image added for a custom shape can no longer be kept with the protocol, and the shape that uses it cannot be identified.',
  },
  connectionsSectionTitle: {
    id: 'protocolBuilder.codebookEntity.connectionsSectionTitle',
    defaultMessage: 'Direction and connections',
    description:
      'Heading of the group of the edge type editor, read by the researcher who designs the protocol, that sets whether edges of the type have a direction and which node types they may connect.',
  },
  directedLabel: {
    id: 'protocolBuilder.codebookEntity.directedLabel',
    defaultMessage: 'Directed',
    description:
      'Label of the switch in the edge type editor, read by the researcher who designs the protocol, that makes edges of the type go from one node to another, rather than simply join two nodes.',
  },
  directedHint: {
    id: 'protocolBuilder.codebookEntity.directedHint',
    defaultMessage:
      'Switch this on when an edge goes from one node to the other, for example "gives advice to". Leave it off when an edge simply joins two nodes, for example "knows".',
    description:
      'Guidance under the Directed switch of the edge type editor, read by the researcher who designs the protocol. The quoted examples are sample relationships: translate them into natural phrases in your language.',
  },
  directionLockedByPedigree: {
    id: 'protocolBuilder.codebookEntity.directionLockedByPedigree',
    defaultMessage:
      'A Family Pedigree stage uses this edge type, so it must stay undirected.',
    description:
      'Shown under the disabled Directed switch of the edge type editor, read by the researcher who designs the protocol, when a Family Pedigree stage uses the edge type, which is undirected. Family Pedigree is the name of a kind of interview stage that draws a family tree.',
  },
  directionLockedInStageEdit: {
    id: 'protocolBuilder.codebookEntity.directionLockedInStageEdit',
    defaultMessage:
      'While other stages use this edge type, or the prompts of this stage set a focal role for it, its direction can only be changed from the codebook, not while a stage is being edited.',
    description:
      'Shown under the disabled Directed switch of the edge type editor, read by the researcher who designs the protocol, when the editor was opened from inside a stage editor and changing the direction would change other stages that use the edge type, or would remove the focal role that the prompts of the stage being edited set for it. The codebook is the part of the protocol that defines node and edge types. A focal role says which end of each edge the node of a prompt is.',
  },
  connectionsLabel: {
    id: 'protocolBuilder.codebookEntity.connectionsLabel',
    defaultMessage: 'Allowed connections',
    description:
      'Label of the list in the edge type editor, read by the researcher who designs the protocol, of the pairs of node types that edges of the type may connect.',
  },
  connectionsHint: {
    id: 'protocolBuilder.codebookEntity.connectionsHint',
    defaultMessage:
      'List the node types that edges of this type may connect. Stages only offer the pairs of nodes listed here.',
    description:
      'Guidance under the Allowed connections list of the edge type editor, read by the researcher who designs the protocol. A stage is one step of an interview.',
  },
  connectionsIncomplete: {
    id: 'protocolBuilder.codebookEntity.connectionsIncomplete',
    defaultMessage:
      'Choose a node type for both ends of each connection, or remove the connection.',
    description:
      'Refusal shown to the researcher who designs the protocol, under the Allowed connections list of the edge type editor, when they save with a row whose node type picker is left empty.',
  },
  connectionsRepeated: {
    id: 'protocolBuilder.codebookEntity.connectionsRepeated',
    defaultMessage: 'Remove the connections that are listed twice.',
    description:
      'Refusal shown to the researcher who designs the protocol, under the Allowed connections list of the edge type editor, when they save with two rows that name the same node types.',
  },
  connectionsMerged: {
    id: 'protocolBuilder.codebookEntity.connectionsMerged',
    defaultMessage:
      '{count, plural, one {One connection named the same two node types as an earlier one and was removed.} other {# connections named the same two node types as earlier ones and were removed.}} The first of each pair was kept.',
    description:
      'Notice read by the researcher who designs the protocol, under the Allowed connections list of the edge type editor, after they made the edge type undirected. Without a direction, a connection from one node type to another and the connection the other way round are the same, so the later one was removed. count is how many were removed.',
  },
  confirmDirectionTitle: {
    id: 'protocolBuilder.codebookEntity.confirmDirectionTitle',
    defaultMessage:
      '{directed, select, true {Make this edge type directed?} other {Make this edge type undirected?}}',
    description:
      'Title of the dialog asking the researcher who designs the protocol to confirm switching the Directed setting of an edge type that stages use. directed is true when the edge type would become directed and false otherwise.',
  },
  confirmDirectionIntro: {
    id: 'protocolBuilder.codebookEntity.confirmDirectionIntro',
    defaultMessage:
      'These stages use this edge type, and change when you save:',
    description:
      'Text before the list of stages in the dialog, read by the researcher who designs the protocol, that confirms switching the Directed setting of an edge type. A stage is one step of an interview.',
  },
  confirmDirectionStage: {
    id: 'protocolBuilder.codebookEntity.confirmDirectionStage',
    defaultMessage:
      '{change, select, losesFocalRole {{stage}: edges will have no direction, and the focal role set on its prompts will be removed.} gainsDirection {{stage}: edges will go from one node to the other.} other {{stage}: edges will have no direction.}}',
    description:
      'One item of the list of stages in the dialog, read by the researcher who designs the protocol, that confirms switching the Directed setting of an edge type. stage is the stage name typed by the researcher. change says what happens: gainsDirection when edges become directed, losesFocalRole when they become undirected and the stage loses the focal role chosen on its prompts (which end of each edge the prompt’s node is), and otherwise when they become undirected.',
  },
  confirmDirectionMerged: {
    id: 'protocolBuilder.codebookEntity.confirmDirectionMerged',
    defaultMessage:
      '{count, plural, one {One allowed connection names the same two node types as an earlier one and will be removed.} other {# allowed connections name the same two node types as earlier ones and will be removed.}} The first of each pair is kept.',
    description:
      'Paragraph of the dialog, read by the researcher who designs the protocol, that confirms making an edge type undirected, when some of its allowed connections differ only in which node type comes first. count is how many will be removed.',
  },
  confirmDirectionAction: {
    id: 'protocolBuilder.codebookEntity.confirmDirectionAction',
    defaultMessage:
      '{directed, select, true {Make directed} other {Make undirected}}',
    description:
      'Confirm button of the dialog, read by the researcher who designs the protocol, that confirms switching the Directed setting of an edge type. directed is true when the edge type would become directed and false otherwise.',
  },
  failureTitle: {
    id: 'protocolBuilder.codebookEntity.failureTitle',
    defaultMessage: 'Could not save this entity',
    description:
      'Heading of the alert shown when the entity editor’s save was refused. The reason follows underneath.',
  },
  submit: {
    id: 'protocolBuilder.codebookEntity.submit',
    defaultMessage: 'Save entity',
    description:
      'Button that saves the codebook entity being edited. Named for the entity because the editor is commonly mounted inside another form that has a save of its own.',
  },
});

const NODE_COLOR_OPTIONS = NodeColorSequence.map((value, index) => ({
  value,
  index: index + 1,
}));

const EDGE_COLOR_OPTIONS = EdgeColorSequence.map((value, index) => ({
  value,
  index: index + 1,
}));

/**
 * The palette, plus whatever this entity type is already stored with.
 *
 * A colour outside the sequence is offered as a swatch of its own rather than
 * dropped: the picker would otherwise show nothing selected for a type that
 * has a colour, and the first swatch the researcher touched would silently
 * replace a value they never saw.
 */
/**
 * The palette this type may be marked in, plus whatever colour it is marked in
 * now if that is not one of them.
 *
 * The swatches carry no `label`: they are the theme's own colour sequences, so
 * the picker names each one after its hue. Only the outside-the-palette
 * swatch needs a name written here, because only its value is arbitrary.
 */
const colorOptions = (
  sequence: readonly Readonly<{ value: string; index: number }>[],
  current: string,
  intl: IntlShape,
): ColorSwatchOption[] => {
  const palette = sequence.map(({ value }) => ({ value }));
  if (current === '' || palette.some(({ value }) => value === current)) {
    return palette;
  }
  return [
    ...palette,
    {
      value: current,
      label: intl.formatMessage(codebookEntityMessages.colorOutsidePalette, {
        color: current,
      }),
    },
  ];
};

/**
 * What is wrong with each field, encoded rather than formatted.
 *
 * A refusal here stands from one submission until the next, which is longer
 * than the language it was written in is guaranteed to last: an application
 * that changes language re-renders this editor without remounting it, and a
 * sentence formatted when the researcher pressed save would sit under a field
 * whose label had moved on without it. `FieldErrors` decodes these where it
 * renders them, so they follow the formatter while they wait.
 */
type EntityFieldErrors = Readonly<
  Partial<
    Record<
      'name' | 'color' | 'shape' | 'shape.dynamic' | 'icon' | 'connections',
      string
    >
  >
>;

/** The default shape a type holds, where it holds one this picker knows. */
const asShapeReference = (value: unknown): NodeShapeReference | undefined =>
  isNodeShapeReference(value) ? value : undefined;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const stringValue = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const replaceDraftProperty = (
  draft: CodebookEntityDraft,
  key: string,
  value: unknown,
): CodebookEntityDraft => {
  const next: SectionDoc = structuredClone(draft);
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
};

const replaceDefaultShape = (
  draft: CodebookEntityDraft,
  value: string,
): CodebookEntityDraft => {
  const currentShape = isRecord(draft.shape) ? draft.shape : {};
  return replaceDraftProperty(draft, 'shape', {
    ...structuredClone(currentShape),
    default: value,
  });
};

const replaceCustomShapes = (
  draft: CodebookEntityDraft,
  shapes: CustomShapes | undefined,
  selected: NodeShapeReference | undefined,
): CodebookEntityDraft => {
  const next = replaceDraftProperty(draft, 'customShapes', shapes);
  return selected === undefined ? next : replaceDefaultShape(next, selected);
};

/**
 * The draft with its shape mapping replaced, or — given nothing — removed.
 *
 * `shape` is rewritten whole rather than patched, because the entity form owns
 * it whole: an absent `dynamic` has to reach the saved document as a key that
 * is not there, which is what switching the feature off means.
 */
const replaceShapeMapping = (
  draft: CodebookEntityDraft,
  mapping: ShapeMappingDraft | undefined,
): CodebookEntityDraft => {
  const currentShape = isRecord(draft.shape) ? draft.shape : {};
  const { dynamic: _dropped, ...rest } = structuredClone(currentShape);
  return replaceDraftProperty(draft, 'shape', {
    ...rest,
    ...(mapping === undefined ? {} : { dynamic: mapping }),
  });
};

/**
 * Takes no formatter: every refusal it produces is encoded, so which words it
 * is read in is decided where it is rendered rather than where it is decided.
 */
const validateFields = (
  subject: CodebookSubject,
  draft: CodebookEntityDraft,
  existingEntityNames: readonly string[],
): EntityFieldErrors => {
  if (subject.entity === 'ego') return {};
  const errors: Partial<Record<keyof EntityFieldErrors, string>> = {};
  const name = normalizeCodebookName(stringValue(draft.name));
  if (name === '') {
    errors.name = createMessageError(codebookEntityMessages.nameRequired);
  } else if (!CodebookNameSchema.safeParse(name).success) {
    errors.name = createMessageError(codebookEntityMessages.nameInvalid, {
      entity: subject.entity,
    });
  } else if (
    existingEntityNames.some(
      (existingName) =>
        normalizeForComparison(existingName) === normalizeForComparison(name),
    )
  ) {
    errors.name = createMessageError(codebookEntityMessages.nameTaken, {
      name,
    });
  }
  if (stringValue(draft.color) === '') {
    errors.color = createMessageError(codebookEntityMessages.colorRequired);
  }
  if (subject.entity === 'edge') {
    const rows = connectionRows(draft);
    if (incompleteConnectionRows(rows).size > 0) {
      errors.connections = createMessageError(
        codebookEntityMessages.connectionsIncomplete,
      );
    } else if (repeatedConnectionRows(rows, isDirectedDraft(draft)).size > 0) {
      errors.connections = createMessageError(
        codebookEntityMessages.connectionsRepeated,
      );
    }
  }
  if (subject.entity === 'node') {
    const shape = isRecord(draft.shape) ? stringValue(draft.shape.default) : '';
    const customShapes = readCustomShapes(draft.customShapes);
    const missingDefault = defaultShapeIssue(shape, customShapes);
    const shapeIssue =
      shape === ''
        ? createMessageError(codebookEntityMessages.shapeRequired)
        : (missingDefault ?? customShapesIssue(customShapes));
    if (shapeIssue !== undefined) errors.shape = shapeIssue;
    const mapping = isRecord(draft.shape) ? draft.shape.dynamic : undefined;
    const mappingIssue =
      mapping === undefined
        ? undefined
        : (shapeMappingIssue(
            shapeMappingDraft(mapping),
            shapeMappingVariables(draft.variables),
          ) ?? mappedShapesIssue(shapeMappingDraft(mapping), customShapes));
    if (mappingIssue !== undefined) errors['shape.dynamic'] = mappingIssue;
    const icon = stringValue(draft.icon);
    if (icon === '')
      errors.icon = createMessageError(codebookEntityMessages.iconRequired);
    else if (!isInterviewerIconName(icon)) {
      errors.icon = createMessageError(codebookEntityMessages.iconUnsupported);
    }
  }
  return errors;
};

/**
 * What to say under the shape field when the host would not keep an
 * image imported in this edit, naming the shape drawn from it where the host
 * said which image it stopped at.
 */
const unavailableImageIssue = (
  draft: CodebookEntityDraft,
  resourceId: string | undefined,
): string => {
  const shapes = readCustomShapes(draft.customShapes);
  const shapeId =
    resourceId === undefined
      ? undefined
      : customShapeForAsset(shapes, resourceId);
  const name = shapeId === undefined ? undefined : shapes?.[shapeId]?.name;
  return name === undefined
    ? createMessageError(codebookEntityMessages.imageUnavailable)
    : createMessageError(codebookEntityMessages.shapeImageUnavailable, {
        name,
      });
};

/**
 * What an edge type's direction and allowed connections are edited against:
 * the node types a connection can name, the stages a change of direction
 * changes, and why the direction cannot be changed here, where it cannot.
 */
export type EdgeTypeEditing = Readonly<{
  nodeTypes: readonly ConnectionNodeType[];
  stagesUsing: readonly StageUsingEdgeType[];
  /**
   * `pedigree`: a Family Pedigree draws the type, which must stay undirected.
   * `stageEdit`: the editor is part of a stage's edit, which can rewrite no
   * other stage, and other stages use the type, or the stage's own prompts
   * set a focal role for it.
   */
  directionLocked?: 'pedigree' | 'stageEdit';
}>;

const directionChange = (
  stage: StageUsingEdgeType,
  directed: boolean,
): 'gainsDirection' | 'losesFocalRole' | 'losesDirection' => {
  if (directed) return 'gainsDirection';
  return stage.losesFocalRoles ? 'losesFocalRole' : 'losesDirection';
};

/**
 * The Directed switch and the Allowed connections list of an edge type.
 *
 * Switching the direction of a type that stages use is asked first, naming
 * each stage and what happens to it; filter and skip logic rules read no
 * direction and are not among them. Making a type undirected merges the
 * connections that become the same pair, keeping the first, and says so.
 */
function EdgeTypeConnectionsFields({
  draft,
  onChange,
  errors,
  disabled,
  edgeType,
}: Readonly<{
  draft: CodebookEntityDraft;
  onChange(draft: CodebookEntityDraft): void;
  errors: EntityFieldErrors;
  disabled: boolean;
  edgeType: EdgeTypeEditing;
}>) {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const [merged, setMerged] = useState(0);
  /*
    The connections as they were before making the type undirected merged
    some, and what the merge left. Switching back to directed while the list
    is still what the merge left puts them back: the researcher took back the
    change that merged them.
  */
  const [unmerged, setUnmerged] = useState<
    Readonly<{ before: ConnectionRow[]; after: ConnectionRow[] }> | undefined
  >(undefined);
  const directed = isDirectedDraft(draft);
  const { stagesUsing, directionLocked } = edgeType;

  const directionSwitched = (next: boolean) => {
    const switched = withDirection(draft, next);
    if (
      next &&
      unmerged !== undefined &&
      isEqual(connectionRows(draft), unmerged.after)
    ) {
      return {
        draft: withConnectionRows(switched.draft, unmerged.before),
        merged: 0,
      };
    }
    return switched;
  };

  const switchDirection = async (next: boolean) => {
    const switched = directionSwitched(next);
    if (stagesUsing.length > 0) {
      const confirmed = await openDialog({
        type: 'choice',
        title: intl.formatMessage(
          codebookEntityMessages.confirmDirectionTitle,
          {
            directed: String(next),
          },
        ),
        description: intl.formatMessage(
          codebookEntityMessages.confirmDirectionIntro,
        ),
        // Making a type directed removes nothing; making it undirected
        // removes what only a direction gives meaning to.
        intent: next ? 'default' : 'warning',
        children: (
          <>
            <ul className="mb-4 list-disc ps-6">
              {stagesUsing.map((stage) => (
                <li key={stage.id}>
                  {intl.formatMessage(
                    codebookEntityMessages.confirmDirectionStage,
                    {
                      change: directionChange(stage, next),
                      // The name is isolated in the direction that the item
                      // would isolate it in as text, so a name such as
                      // "2024" reads right to left in a right-to-left item.
                      stage: (
                        <span
                          dir={isolateDirection(stage.name, intl.direction)}
                          className="text-match-parent"
                        >
                          {stage.name}
                        </span>
                      ),
                    },
                  )}
                </li>
              ))}
            </ul>
            {switched.merged > 0 && (
              <Paragraph>
                {intl.formatMessage(
                  codebookEntityMessages.confirmDirectionMerged,
                  { count: switched.merged },
                )}
              </Paragraph>
            )}
          </>
        ),
        actions: {
          primary: {
            label: intl.formatMessage(
              codebookEntityMessages.confirmDirectionAction,
              { directed: String(next) },
            ),
            value: true,
          },
          cancel: {
            label: intl.formatMessage(commonMessages.cancel),
            value: false,
          },
        },
      });
      if (confirmed !== true) return;
    }
    setMerged(switched.merged);
    setUnmerged(
      switched.merged > 0
        ? {
            before: connectionRows(draft),
            after: connectionRows(switched.draft),
          }
        : undefined,
    );
    onChange(switched.draft);
  };

  const lockedHint =
    directionLocked === 'pedigree'
      ? codebookEntityMessages.directionLockedByPedigree
      : directionLocked === 'stageEdit'
        ? codebookEntityMessages.directionLockedInStageEdit
        : undefined;

  return (
    <Section
      title={intl.formatMessage(codebookEntityMessages.connectionsSectionTitle)}
    >
      <UnconnectedField
        name="edgeDirection"
        label={intl.formatMessage(codebookEntityMessages.directedLabel)}
        hint={intl.formatMessage(
          lockedHint ?? codebookEntityMessages.directedHint,
        )}
        component={ToggleField}
        value={directed}
        onChange={(value) => void switchDirection(value === true)}
        disabled={disabled || directionLocked !== undefined}
        inline
      />
      <UnconnectedField
        name="connections"
        label={intl.formatMessage(codebookEntityMessages.connectionsLabel)}
        hint={intl.formatMessage(codebookEntityMessages.connectionsHint)}
        component={AllowedConnectionsField}
        isDirected={directed}
        nodeTypes={edgeType.nodeTypes}
        showIncomplete={errors.connections !== undefined}
        value={connectionRows(draft)}
        onChange={(rows) => {
          setMerged(0);
          onChange(withConnectionRows(draft, rows ?? []));
        }}
        disabled={disabled}
        errors={
          errors.connections === undefined ? undefined : [errors.connections]
        }
        showErrors
      />
      {merged > 0 && (
        <Alert variant="info" appearance="soft" density="compact">
          <AlertDescription>
            {intl.formatMessage(codebookEntityMessages.connectionsMerged, {
              count: merged,
            })}
          </AlertDescription>
        </Alert>
      )}
    </Section>
  );
}

type CodebookEntityFieldsProps = Readonly<{
  subject: CodebookSubject;
  draft: CodebookEntityDraft;
  /** The definition the editor was opened to (`CodebookDefinitionSectionProps`). */
  focus?: string;
  /** The DOM id of a node type's Label section (`LabelSection`). */
  labelSectionId?: string;
  /**
   * Changes the draft, given it as it is at the moment of the change, so
   * that changes made one after another before the next render all count.
   */
  onUpdate(update: (draft: CodebookEntityDraft) => CodebookEntityDraft): void;
  errors?: EntityFieldErrors;
  disabled?: boolean;
  /**
   * Given, an edge type is offered its direction and allowed connections; a
   * host with no protocol to judge them against leaves it out.
   */
  edgeType?: EdgeTypeEditing;
}>;

/**
 * Controlled entity-property fields, independent of any host or store: the
 * type's name and appearance, and the sections that edit its definitions (a
 * node type's Label, and the dynamic attributes of every entity type), where
 * the root of the builder supplies them (`CodebookDefinitionSections`). The
 * participant has only its dynamic attributes here; its attributes are
 * edited from the attribute list.
 */
function CodebookEntityFields({
  subject,
  draft,
  focus,
  labelSectionId,
  onUpdate,
  errors = {},
  disabled = false,
  edgeType,
}: CodebookEntityFieldsProps) {
  const intl = useAppIntl();
  const { LabelSection, DynamicAttributesSection } =
    useCodebookDefinitionSections();
  const onChange = (next: CodebookEntityDraft) => onUpdate(() => next);
  const definitionProps = {
    subject,
    draft,
    onDraftChange: onUpdate,
    disabled,
    ...(focus === undefined ? {} : { focus }),
  };
  const dynamicAttributes = DynamicAttributesSection !== undefined && (
    <DynamicAttributesSection {...definitionProps} />
  );

  if (subject.entity === 'ego') return dynamicAttributes;

  const storedShape = isRecord(draft.shape) ? draft.shape : {};
  const storedDefaultShape = storedShape.default;
  const currentDefaultShape = asShapeReference(storedDefaultShape);
  const currentMapping =
    storedShape.dynamic === undefined
      ? undefined
      : shapeMappingDraft(storedShape.dynamic);
  const customShapes = readCustomShapes(draft.customShapes);

  const currentColor = stringValue(draft.color);
  const colors =
    subject.entity === 'node'
      ? colorOptions(NODE_COLOR_OPTIONS, currentColor, intl)
      : colorOptions(EDGE_COLOR_OPTIONS, currentColor, intl);

  return (
    <>
      <Section
        title={intl.formatMessage(codebookEntityMessages.identitySectionTitle)}
        description={intl.formatMessage(
          codebookEntityMessages.identitySectionDescription,
        )}
      >
        <UnconnectedField
          name="name"
          label={intl.formatMessage(codebookEntityMessages.nameLabel, {
            entity: subject.entity,
          })}
          hint={intl.formatMessage(codebookEntityMessages.nameHint, {
            entity: subject.entity,
          })}
          component={InputField}
          placeholder={intl.formatMessage(
            codebookEntityMessages.namePlaceholder,
            {
              entity: subject.entity,
            },
          )}
          value={stringValue(draft.name)}
          onChange={(value) =>
            onChange(replaceDraftProperty(draft, 'name', value ?? ''))
          }
          required
          disabled={disabled}
          errors={errors.name === undefined ? undefined : [errors.name]}
          showErrors
        />
      </Section>

      {/* A node's colour is one part of how it is drawn, and sits with
          the rest of its appearance below. An edge has only its colour. */}
      {subject.entity === 'edge' && (
        <Section
          title={intl.formatMessage(codebookEntityMessages.colorSectionTitle)}
        >
          <UnconnectedField
            name="color"
            label={intl.formatMessage(codebookEntityMessages.colorLabel, {
              entity: subject.entity,
            })}
            hint={intl.formatMessage(codebookEntityMessages.colorHint, {
              entity: subject.entity,
            })}
            component={ColorPickerField}
            value={currentColor}
            onChange={(value) =>
              onChange(replaceDraftProperty(draft, 'color', value))
            }
            options={colors}
            required
            disabled={disabled}
            errors={errors.color === undefined ? undefined : [errors.color]}
            showErrors
          />
        </Section>
      )}

      {subject.entity === 'edge' && edgeType !== undefined && (
        <EdgeTypeConnectionsFields
          draft={draft}
          onChange={onChange}
          errors={errors}
          disabled={disabled}
          edgeType={edgeType}
        />
      )}

      {subject.entity === 'node' && (
        <>
          <Section
            title={intl.formatMessage(
              codebookEntityMessages.appearanceSectionTitle,
            )}
            description={intl.formatMessage(
              codebookEntityMessages.appearanceSectionDescription,
            )}
          >
            <UnconnectedField
              name="color"
              label={intl.formatMessage(codebookEntityMessages.colorLabel, {
                entity: subject.entity,
              })}
              hint={intl.formatMessage(codebookEntityMessages.colorHint, {
                entity: subject.entity,
              })}
              component={ColorPickerField}
              value={currentColor}
              onChange={(value) =>
                onChange(replaceDraftProperty(draft, 'color', value))
              }
              options={colors}
              required
              disabled={disabled}
              errors={errors.color === undefined ? undefined : [errors.color]}
              showErrors
            />

            <UnconnectedField
              name="shape"
              label={intl.formatMessage(codebookEntityMessages.shapeLabel)}
              hint={intl.formatMessage(codebookEntityMessages.shapeHint)}
              component={NodeShapeField}
              nodeColor={currentColor}
              customShapes={customShapes}
              usage={customShapeUsage(currentDefaultShape, currentMapping)}
              onCustomShapesChange={(shapes, selected) =>
                onChange(replaceCustomShapes(draft, shapes, selected))
              }
              value={currentDefaultShape}
              onChange={(value) =>
                onChange(replaceDefaultShape(draft, String(value)))
              }
              required
              disabled={disabled}
              errors={errors.shape === undefined ? undefined : [errors.shape]}
              showErrors
            />

            {/* Spaced from the icon below as one field is from the next. */}
            <div className="mb-8">
              <NodeShapeMappingFields
                nodeColor={currentColor}
                customShapes={customShapes}
                variables={shapeMappingVariables(draft.variables)}
                {...(currentDefaultShape === undefined
                  ? {}
                  : { defaultShape: currentDefaultShape })}
                {...(currentMapping === undefined
                  ? {}
                  : { value: currentMapping })}
                onChange={(mapping) =>
                  onChange(replaceShapeMapping(draft, mapping))
                }
                {...(errors['shape.dynamic'] === undefined
                  ? {}
                  : { error: errors['shape.dynamic'] })}
                disabled={disabled}
              />
            </div>

            <UnconnectedField
              name="icon"
              label={intl.formatMessage(codebookEntityMessages.iconLabel)}
              hint={intl.formatMessage(codebookEntityMessages.iconHint)}
              component={IconPicker}
              value={stringValue(draft.icon)}
              onChange={(value) =>
                onChange(replaceDraftProperty(draft, 'icon', value ?? ''))
              }
              required
              disabled={disabled}
              errors={errors.icon === undefined ? undefined : [errors.icon]}
              showErrors
            />
          </Section>
          {LabelSection !== undefined && (
            <LabelSection
              {...definitionProps}
              {...(labelSectionId === undefined ? {} : { id: labelSectionId })}
            />
          )}
        </>
      )}
      {dynamicAttributes}
    </>
  );
}

/**
 * The chrome of the dialog this editor is opened in, for a host that opens it
 * in one.
 *
 * Given, the editor renders the dialog itself and puts its Cancel and its save
 * in the dialog's own `footer`, where every other dialog in the package keeps
 * them. That is only possible from here: the footer pins the first of its children
 * left, so the two controls have to BE the footer's children rather than
 * arrive inside something the host wrapped around them.
 *
 * Absent, the editor renders bare and keeps its controls beneath the fields,
 * which is what a page host mounting it in a column of its own wants.
 */
export type CodebookEntityEditorDialogProps = Readonly<{
  /** The dialog's own heading; also the label of the trigger that opened it. */
  title: string;
  /**
   * Whether the dialog is open.
   *
   * A host closes it by turning this false and keeping the editor mounted,
   * NOT by unmounting the editor: the exit animation belongs to the dialog,
   * and an editor dropped the moment it closes takes the animation with it —
   * the dialog vanishes rather than closing. `onExitComplete` says when the
   * editor may go.
   */
  open: boolean;
  /** Called once the dialog has finished animating out — see `open`. */
  onExitComplete?: () => void;
  /** Where focus returns when the dialog closes — see `Dialog.finalFocus`. */
  finalFocus?: DialogProps['finalFocus'];
}>;

type CommonEditorProps = Readonly<{
  /** Must change on every open, even when the same entity is reopened. */
  sessionKey: string;
  dialog?: CodebookEntityEditorDialogProps;
  subject: CodebookSubject;
  initialDraft: CodebookEntityDraft;
  /** Names of the other entities that this draft must not collide with. */
  existingEntityNames: readonly string[];
  /** Disables editing and submission without discarding the current draft. */
  readOnly?: boolean;
  /**
   * The definition to open the editor to: `LABEL_DEFINITION_KEY` for a node
   * type's Label, or the id of a dynamic attribute.
   */
  focus?: string;
  /**
   * Given, an edge type is offered its direction and allowed connections; a
   * host with no protocol to judge them against leaves it out.
   */
  edgeType?: EdgeTypeEditing;
  /**
   * Writes the section, and answers with what became of it.
   *
   * `promote` names the files imported while the editor was open, such as a
   * custom shape's SVG, for the host to commit in the same write.
   */
  onSubmit(
    document: SectionDoc,
    promote?: ResourcePromotion,
  ): Promise<CodebookWriteOutcome>;
  onCancel?(): void;
}>;

export type CodebookEntityEditorProps = CommonEditorProps &
  (
    | Readonly<{
        mode: 'create';
        authoritativeDocument?: never;
        /** Completes navigation after a create, whose section id is new. */
        onApplied(
          outcome: Extract<CodebookWriteOutcome, { status: 'applied' }>,
        ): void;
      }>
    | Readonly<{
        mode: 'update';
        authoritativeDocument: SectionDoc;
        onApplied?(
          outcome: Extract<CodebookWriteOutcome, { status: 'applied' }>,
        ): void;
      }>
  );

/**
 * Reusable entity editor. The host owns only the write and the close or
 * navigation chrome around it.
 *
 * Each opening is an edit of its own for the files imported in it: they are
 * promoted with the save, and discarded when the editor goes without one.
 * Keyed by the opening, so reopening starts a fresh draft and a fresh edit.
 *
 * Opened from inside a stage editor it is part of that stage's edit instead:
 * its save is kept with the stage's draft (see `StagedCodebookStore`), so the
 * files imported in it are the stage edit's too, promoted by the stage's save
 * and discarded with its cancel. Those imported in a dialog that is cancelled
 * are discarded with the dialog.
 */
export default function CodebookEntityEditor(props: CodebookEntityEditorProps) {
  if (useStagedCodebookStore() !== undefined) {
    return <EntityEditor key={props.sessionKey} {...props} />;
  }
  return (
    <ResourceClientProvider key={props.sessionKey}>
      <EntityEditor {...props} />
    </ResourceClientProvider>
  );
}

function EntityEditor({
  dialog,
  subject,
  focus,
  initialDraft,
  existingEntityNames,
  readOnly = false,
  edgeType,
  onSubmit,
  onCancel,
  ...modeProps
}: CodebookEntityEditorProps) {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const staged = useStagedResources();
  const partOfStageEdit = useStagedCodebookStore() !== undefined;
  // Files imported here and abandoned with the dialog are not the stage's to
  // promote (see `useDialogUploadCheckpoint`).
  const keepUploads = useDialogUploadCheckpoint(partOfStageEdit);
  // The save lives in the dialog's footer, outside the `<form>` element, so it
  // names the form it submits rather than being inside it.
  const formDomId = useId();
  const labelSectionId = useId();
  const [draft, setDraft] = useState<CodebookEntityDraft>(initialDraft);
  // The draft as it opened. `initialDraft` follows the live section on an
  // update, so a collaborator's change would otherwise read as unsaved work.
  const [openedDraft] = useState(() => canonicalize(initialDraft));
  const [errors, setErrors] = useState<EntityFieldErrors>({});
  // A record rather than the sentence, so a second refusal saying the same
  // thing is still a new failure for the effect below to move focus to.
  const [failure, setFailure] =
    useState<Readonly<{ message: string; held: boolean }>>();
  const [busy, setBusy] = useState(false);
  const failureRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (failure !== undefined) failureRef.current?.focus();
  }, [failure]);

  // Errors are only ever set by a refused save, so each new set is a refusal
  // whose first field the researcher is taken to.
  useEffect(() => {
    const fieldErrors = Object.fromEntries(
      Object.entries(errors).map(([field, message]) => [field, [message]]),
    );
    focusFirstError({ formErrors: [], fieldErrors }, formRef.current);
  }, [errors]);

  const requestClose = useDiscardDraftGuard({
    hasDraft: () => canonicalize(draft) !== openedDraft,
    onClose: () => onCancel?.(),
    open: dialog?.open ?? true,
    blocked: busy,
  });

  const dirty =
    modeProps.mode === 'create' ||
    canonicalize(draft) !== canonicalize(modeProps.authoritativeDocument);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Stops at this form: a `Dialog` portals out of the DOM but stays a React
    // descendant, so React would otherwise hand this submit to the form the
    // editor was opened from — `SubjectSection` mounts it inside the stage
    // form — and save that instead. `preventDefault` alone only stops the
    // browser's own navigation, which is not what propagates here.
    event.stopPropagation();
    if (readOnly || busy || !dirty) return;
    const fieldErrors = validateFields(subject, draft, existingEntityNames);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setFailure(undefined);
    // A Label or a dynamic attribute that shows itself is said under its
    // value, and named here.
    const [definitionProblem] = codebookDefinitionProblems(subject, draft);
    if (definitionProblem !== undefined) {
      setFailure({
        message: namedCodebookDefinitionProblem({
          subject,
          typeName: stringValue(draft.name),
          entityDefinition: draft,
          problem: definitionProblem,
        }),
        held: false,
      });
      return;
    }
    // Without the conditions and functions that no Label or dynamic
    // attribute reads any more.
    const saved = entityDocumentAsSaved(draft, localization).document;

    let document: SectionDoc;
    try {
      document =
        modeProps.mode === 'create'
          ? documentForNewEntity({ subject, draft: saved })
          : documentWithEntityProperties({
              subject,
              authoritativeDocument: modeProps.authoritativeDocument,
              draft: saved,
              // Removing every custom shape leaves the draft without the key,
              // which would otherwise keep the stored shapes; so does what
              // the save left out of the type's definitions. An edge type
              // made undirected, or left with no allowed connections, loses
              // those keys the same way.
              unsetProperties: [
                ...entityPropertiesAbsentFrom(saved),
                ...EDGE_TYPE_RULE_KEYS.filter(
                  (key) => !Object.hasOwn(saved, key),
                ),
              ],
            });
    } catch (error: unknown) {
      // Everything the entity schema refuses past `validateFields` is written
      // for whoever reads a log, so the researcher gets the package's own words
      // for a save that did not happen.
      setFailure({
        message:
          error instanceof InvalidCodebookDraftError
            ? draftRefusalMessage(error)
            : codebookRefusalMessage({ kind: 'unexplained' }),
        held: false,
      });
      return;
    }

    setBusy(true);
    try {
      const promotion = staged.promotion();
      const outcome = await onSubmit(document, promotion);
      if (outcome.status === 'applied') {
        // Kept with a stage's draft, the files are still the stage's to
        // promote when it is saved.
        if (partOfStageEdit) keepUploads();
        else staged.promoted(promotion);
        if (modeProps.mode === 'create') modeProps.onApplied(outcome);
        else modeProps.onApplied?.(outcome);
        return;
      }
      if (
        outcome.refusal.kind === 'promotionFailed' &&
        subject.entity === 'node'
      ) {
        // The one promotion failure the researcher fixes in a field: the
        // image behind a custom shape has gone, and deleting the shape is
        // what lets the save through.
        setErrors({
          shape: unavailableImageIssue(draft, outcome.refusal.resourceId),
        });
        return;
      }
      setFailure({
        message: outcome.message,
        held: outcome.refusal.kind === 'held',
      });
    } catch {
      setFailure({
        message: codebookRefusalMessage({ kind: 'unexplained' }),
        held: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const interactionDisabled = readOnly || busy;

  // The editor writes no heading of its own: it is opened under a title that
  // already names it — the dialog's, or the page host's — and a second one
  // would only restate it. Its sections and its alert count from that title instead.
  const body = (
    <>
      {failure !== undefined && (
        <Alert
          ref={failureRef}
          // A section somebody else is holding is not a fault: the change
          // is fine and lands once they are finished, so it is said in
          // the register of a notice rather than of an error.
          variant={failure.held ? 'warning' : 'destructive'}
          appearance="soft"
          density="compact"
          tabIndex={-1}
          className="mb-6"
        >
          <AlertTitle>
            {intl.formatMessage(codebookEntityMessages.failureTitle)}
          </AlertTitle>
          <AlertDescription>
            {/* Decoded here, not where it was raised: a refusal stands
                until the next save, so it follows a change of language
                while it waits. One already written for a researcher is
                not ours to decode and passes through. */}
            {formatMessageError(failure.message, intl) ?? failure.message}
          </AlertDescription>
        </Alert>
      )}

      <CodebookEntityFields
        subject={subject}
        draft={draft}
        {...(focus === undefined ? {} : { focus })}
        labelSectionId={labelSectionId}
        onUpdate={setDraft}
        errors={errors}
        disabled={interactionDisabled}
        {...(edgeType === undefined ? {} : { edgeType })}
      />
    </>
  );

  const actions = (
    <>
      {onCancel !== undefined && (
        <Button
          type="button"
          color="default"
          onClick={requestClose}
          disabled={busy}
        >
          {intl.formatMessage(commonMessages.cancel)}
        </Button>
      )}
      <Button
        type="submit"
        form={formDomId}
        color="primary"
        disabled={interactionDisabled || !dirty}
      >
        {intl.formatMessage(
          busy ? codebookEditingMessages.saving : codebookEntityMessages.submit,
        )}
      </Button>
    </>
  );

  const form = (tail?: ReactNode) => (
    <form
      ref={formRef}
      id={formDomId}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
    >
      {body}
      {tail}
    </form>
  );

  if (dialog !== undefined) {
    return (
      <Dialog
        open={dialog.open}
        onExitComplete={dialog.onExitComplete}
        title={dialog.title}
        size="readable"
        // A save in flight refuses every way out, because the dialog is about
        // to show what became of it. Escape, a press outside and the close
        // button all arrive at `closeDialog`, so the guard refusing there
        // covers all three — and `dismissible` takes the close button away
        // rather than leaving a control on screen that does nothing.
        dismissible={!busy}
        closeDialog={requestClose}
        {...(dialog.finalFocus === undefined
          ? {}
          : { finalFocus: dialog.finalFocus })}
        // Opened to a node type's Label, the dialog starts in its editor
        // (the Label section starts switched on for it). The one place that
        // focus is put there: the dialog decides where focus starts, and an
        // editor that took focus itself would race it.
        {...(focus === LABEL_DEFINITION_KEY
          ? {
              initialFocus: () =>
                document
                  .getElementById(labelSectionId)
                  ?.querySelector<HTMLElement>('[contenteditable="true"]') ??
                true,
            }
          : {})}
        footer={actions}
      >
        {form()}
      </Dialog>
    );
  }

  return (
    <Surface spacing="md" shadow="md" noContainer>
      {form(
        <div className="mt-6 flex flex-wrap justify-end gap-3">{actions}</div>,
      )}
    </Surface>
  );
}
