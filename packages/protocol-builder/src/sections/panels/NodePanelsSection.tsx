import { Redacted } from 'effect';
import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  defineMessages,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Field from '@codaco/fresco-ui/form/Field/Field';
import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import ArrayField from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import Section from '@codaco/fresco-ui/Section';
import type { Asset } from '@codaco/protocol-validation';

import AssetPickerField from '../../fields/AssetPickerField.tsx';
import ColumnMappingField from '../../fields/ColumnMappingField.tsx';
import { DynamicTextPreview } from '../../fields/DynamicTextPreview.tsx';
import { LocalizedInputField } from '../../fields/LocalizedStringField.tsx';
import { FilterRuleSetField } from '../../fields/RuleSetField.tsx';
import { withoutAbsentEntries } from '../../form/absentValues.ts';
import {
  RowDialog,
  RowList,
  RowListItem,
  rowId,
  rowsOf,
  rowTemplate,
  type RowListConfig,
  type RowValues,
  type RowEditorProps,
  type RowPreviewProps,
  type RowSaveOutcome,
} from '../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import { asLocalizedString } from '../../localization/localizedText.ts';
import { useLocalizedText } from '../../localization/ProtocolLocalization.tsx';
import { useStagedResources } from '../../resources/client.tsx';
import { acceptsResourceKind } from '../../resources/components/resourceKinds.ts';
import type {
  ResourceDescriptor,
  ResourceKind,
} from '../../resources/types.ts';
import type { DataFileRowAttributes } from '../../rules/dataFileRuleAttributes.ts';
import {
  type RowFilterClearWords,
  useRowFilterCapability,
  useRowFilterValidation,
} from '../../rules/rowFilter.ts';
import { DataFileRowAttributesProvider } from '../../rules/ruleCodebookSource.ts';
import {
  isRuleSetValue,
  ruleSetRules,
  ruleSetTargets,
  type RuleSetVariant,
} from '../../rules/ruleSet.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useLatest } from '../../state/useLatest.ts';
import { useRowValue } from '../AttributeCodebookControls.tsx';
import BuilderSection, { type SectionCapability } from '../BuilderSection.tsx';
import {
  readColumnMapping,
  type ColumnMappingEntry,
  type ColumnMappingOwner,
  nodeTypeName,
  useDataFileColumns,
  useColumnMappingRule,
  useMaintainedColumnMapping,
} from '../data-file-columns/useColumnMapping.ts';
import { useStageSubject } from '../useStageSubject.ts';

/** Where every name generator that offers side panels keeps them. */
const PANELS = 'panels';

/** Where a panel keeps the attribute that each column of its file is stored in. */
const COLUMN_MAPPING = 'columnMapping';

/**
 * The value a panel holds when it lists the people the interview itself has
 * already named, rather than an imported file. Not an asset id, so no resource
 * is looked up for it.
 */
const INTERVIEW_NETWORK = 'existing';

/**
 * Two, because a name generator shows its panels beside the interview and a
 * third would leave nothing to nominate into. The schema does not cap them;
 * the screen does.
 */
const MAX_PANELS = 2;

export const nodePanelsMessages = defineMessages({
  title: {
    id: 'protocolBuilder.nodePanels.title',
    defaultMessage: 'Side panels',
    description:
      'Heading of the section adding lists of people beside a name generator, so the participant can nominate someone without typing their name again. A name generator is the step of an interview where a participant names the people they know.',
  },
  description: {
    id: 'protocolBuilder.nodePanels.description',
    defaultMessage:
      'Side panels allow you to show up to two separate lists of nodes, that the participant can choose to add to this prompt by dragging and dropping.',
    description:
      'Description of the side-panels section. A stage is one step of an interview.',
  },
  waitingDescription: {
    id: 'protocolBuilder.nodePanels.waitingDescription',
    defaultMessage: 'Select a node type to configure side panels.',
    description:
      'Shown in place of the side-panels section’s description while the researcher has not yet chosen which node type the stage is about, so a panel would have nothing to be about.',
  },
  fieldLabel: {
    id: 'protocolBuilder.nodePanels.fieldLabel',
    defaultMessage: 'Create or edit panels',
    description: 'Label of the list of side panels inside the section.',
  },
  addLabel: {
    id: 'protocolBuilder.nodePanels.addLabel',
    defaultMessage: 'Add new panel',
    description:
      'Button that opens the dialog for adding one more side panel. Whole rather than a generic "Add", because a stage editor shows several lists at once and they would otherwise be indistinguishable to anyone navigating by a list of buttons.',
  },
  addTitle: {
    id: 'protocolBuilder.nodePanels.addTitle',
    defaultMessage: 'Create panel',
    description:
      'Title of the dialog a researcher fills in to add one more side panel.',
  },
  editTitle: {
    id: 'protocolBuilder.nodePanels.editTitle',
    defaultMessage: 'Edit panel',
    description:
      'Title of the dialog a researcher fills in to change a side panel they have already added.',
  },
  itemNoun: {
    id: 'protocolBuilder.nodePanels.itemNoun',
    defaultMessage: 'panel',
    description:
      'What one row of the side-panel list is called inside things said ABOUT it — "Edit panel", "Delete this panel?" — so it is lower case and singular. A side panel lists people beside a name generator for the participant to nominate from.',
  },
  emptyState: {
    id: 'protocolBuilder.nodePanels.emptyState',
    defaultMessage: 'No side panels configured.',
    description:
      'Shown in place of the side-panel list while the stage has none.',
  },
  incompletePanel: {
    id: 'protocolBuilder.nodePanels.incompletePanel',
    defaultMessage:
      'Every panel needs a title and a source of people. Open the unfinished panel and complete it.',
    description:
      'Refusal shown above the side-panel list when a panel is missing its title or the source of the people it lists.',
  },
  tooManyPanels: {
    id: 'protocolBuilder.nodePanels.tooManyPanels',
    defaultMessage:
      'This stage has more side panels than a name generator can show. Delete panels until two are left.',
    description:
      'Refusal shown above the side-panel list when the stage arrived holding more panels than fit beside an interview. Refused rather than trimmed, because deleting a panel a researcher wrote is their decision. A stage is one step of an interview.',
  },
  panelTitleLabel: {
    id: 'protocolBuilder.nodePanels.panelTitleLabel',
    defaultMessage: 'Panel title',
    description:
      'Label of the box holding the words the participant reads above one side panel.',
  },
  panelTitleHint: {
    id: 'protocolBuilder.nodePanels.panelTitleHint',
    defaultMessage:
      'The panel title will be shown above the list of nodes within the panel.',
    description: 'Guidance under the panel-title box.',
  },
  panelTitleRequired: {
    id: 'protocolBuilder.nodePanels.panelTitleRequired',
    defaultMessage: 'Give this panel a title.',
    description:
      'Refusal shown when a researcher saves a side panel with no title, which the participant would read as an unlabelled list.',
  },
  sourceLabel: {
    id: 'protocolBuilder.nodePanels.sourceLabel',
    defaultMessage: 'Data source for panel {position, number}',
    description:
      'Label of the control choosing where the people one side panel lists come from. position is the panel’s own place in the list, counting from one; a stage may hold two panels and the label is what tells their controls apart.',
  },
  sourceHint: {
    id: 'protocolBuilder.nodePanels.sourceHint',
    defaultMessage:
      'Choose where this panel’s data comes from: the in-progress interview session (“People you have already named”), or a network data file you have added to this protocol.',
    description:
      'Guidance under the control choosing where one side panel’s people come from, naming the two kinds of source. The quoted phrase is the name the interview gives its own network.',
  },
  sourceNotNetwork: {
    id: 'protocolBuilder.nodePanels.sourceNotNetwork',
    defaultMessage:
      'A panel is set to list something that is not network data. Open it and choose a data file, or the people named so far.',
    description:
      'Refusal shown above the side-panel list when a panel names an imported resource that is not participant data — a picture, a recording or a map layer — which the interview could not read as a list of people. Network data is imported participant data: a roster of people and the ties between them.',
  },
  sourceRequired: {
    id: 'protocolBuilder.nodePanels.sourceRequired',
    defaultMessage: 'Choose where the people in this panel come from.',
    description:
      'Refusal shown when a researcher saves a side panel without saying who it lists.',
  },
  configurationGroupTitle: {
    id: 'protocolBuilder.nodePanels.configurationGroupTitle',
    defaultMessage: 'Configuration',
    description:
      'Heading of the first half of the dialog for one side panel, holding the panel’s title and the source of the people it lists.',
  },
  configurationGroupDescription: {
    id: 'protocolBuilder.nodePanels.configurationGroupDescription',
    defaultMessage:
      'Name this panel, and choose where the people it lists come from.',
    description:
      'Description of the first half of the side-panel dialog, saying what its two controls settle: what the participant reads above the panel, and whether it lists the people named so far in the interview or the contents of an imported file.',
  },
  filterGroupTitle: {
    id: 'protocolBuilder.nodePanels.filterGroupTitle',
    defaultMessage: 'Panel filter',
    description:
      'Heading of the second half of the dialog for one side panel, narrowing who appears in it.',
  },
  filterGroupDescription: {
    id: 'protocolBuilder.nodePanels.filterGroupDescription',
    defaultMessage:
      'Filter the nodes and edges displayed to participants in this panel.',
    description:
      'Description of the panel-filter half of the side-panel dialog.',
  },
  filterRulesLabel: {
    id: 'protocolBuilder.nodePanels.filterRulesLabel',
    defaultMessage: 'Filter rules',
    description:
      'Label of the rule builder narrowing which people appear in one side panel.',
  },
  filterRulesHint: {
    id: 'protocolBuilder.nodePanels.filterRulesHint',
    defaultMessage:
      'Create one or more rules that must match in order for a node or edge to be shown in this panel.',
    description: 'Guidance under one side panel’s filter rules.',
  },
  filterClearTitle: {
    id: 'protocolBuilder.nodePanels.filterClearTitle',
    defaultMessage: 'This will clear this panel’s filter',
    description:
      'Title of the dialog asking a researcher to confirm switching off one side panel’s filter, which throws away every rule in it.',
  },
  filterClearDescription: {
    id: 'protocolBuilder.nodePanels.filterClearDescription',
    defaultMessage:
      'This will clear the filter, and delete any rules you have created for it. Do you want to continue?',
    description:
      'Body of the dialog confirming that switching one side panel’s filter off throws away every rule in it.',
  },
  filterClearConfirm: {
    id: 'protocolBuilder.nodePanels.filterClearConfirm',
    defaultMessage: 'Clear filter',
    description:
      'Action that confirms switching one side panel’s filter off and discarding its rules.',
  },
  unanswerableRulesClearTitle: {
    id: 'protocolBuilder.nodePanels.unanswerableRulesClearTitle',
    defaultMessage: 'This will delete rules an imported file cannot answer',
    description:
      'Title of the dialog asked when a side panel stops listing the interview’s own network, because rules about connections between people, or about the participant themselves, cannot be answered by an imported file.',
  },
  unanswerableRulesClearDescription: {
    id: 'protocolBuilder.nodePanels.unanswerableRulesClearDescription',
    defaultMessage:
      'Rules about connections between people, or about the participant themselves, ask about the interview the participant is doing — and an imported file is no part of it, so they would match nobody. Delete them and use the file, or cancel to keep the rules and go on listing the people named so far.',
    description:
      'Body of the dialog asked when a side panel stops listing the interview’s own network, naming both answers: delete the rules an imported file cannot answer, or cancel and keep reading the interview.',
  },
  unanswerableRulesClearConfirm: {
    id: 'protocolBuilder.nodePanels.unanswerableRulesClearConfirm',
    defaultMessage: 'Delete the rules',
    description:
      'Action that confirms deleting the side panel’s rules an imported file cannot answer, so the panel can list that file instead.',
  },
  clearTitle: {
    id: 'protocolBuilder.nodePanels.clearTitle',
    defaultMessage: 'This will delete your panel configuration',
    description:
      'Title of the dialog asking a researcher to confirm switching off the section that adds panels of people beside a name generator for the participant to nominate from.',
  },
  clearDescription: {
    id: 'protocolBuilder.nodePanels.clearDescription',
    defaultMessage:
      'This will clear your panel configuration, and delete any filter rules you have created. Do you want to continue?',
    description:
      'Body of the dialog confirming that switching off the side panels discards the panels and the filter rules written for them. A stage is one step of an interview.',
  },
  clearConfirm: {
    id: 'protocolBuilder.nodePanels.clearConfirm',
    defaultMessage: 'Remove panels',
    description:
      'Action that confirms switching the side panels off and deleting them.',
  },
  interviewSource: {
    id: 'protocolBuilder.nodePanels.interviewSource',
    defaultMessage: 'the people named so far',
    description:
      'How a side panel’s source reads inside the sentence summarising the panel in the list — "Lists the people named so far." — when the panel draws on the interview’s own network. Lower case and mid-sentence.',
  },
  missingSource: {
    id: 'protocolBuilder.nodePanels.missingSource',
    defaultMessage: 'a network that is no longer in this protocol',
    description:
      'How a side panel’s source reads inside the sentence summarising the panel in the list when it names an imported file the protocol no longer holds. Lower case and mid-sentence.',
  },
  untitledPanel: {
    id: 'protocolBuilder.nodePanels.untitledPanel',
    defaultMessage: 'Untitled panel',
    description:
      'Stands in for the name of a side panel in the list while the researcher has not given it one.',
  },
  columnsGroupTitle: {
    id: 'protocolBuilder.nodePanels.columnsGroupTitle',
    defaultMessage: 'Data file columns',
    description:
      'Heading of the part of the side-panel dialog that maps each column of the panel’s data file to an attribute of the stage’s node type. Shown only when the panel lists the people in a data file.',
  },
  columnsGroupDescription: {
    id: 'protocolBuilder.nodePanels.columnsGroupDescription',
    defaultMessage:
      'For each column of the data file, choose the attribute of {type} nodes that stores its values. Columns that you do not map are not included in the nodes that this panel creates.',
    description:
      'Description of the part of the side-panel dialog that maps the columns of the panel’s data file to attributes. type is the name of the stage’s node type, written by the researcher, such as “Person”; it is not translated.',
  },
  fileUnreadableTitle: {
    id: 'protocolBuilder.nodePanels.fileUnreadableTitle',
    defaultMessage: 'This data file could not be read',
    description:
      'Warning heading in the side-panel dialog when the panel’s data file could not be opened, so its columns cannot be mapped. The reason underneath comes from the application hosting this editor.',
  },
  panelSummary: {
    id: 'protocolBuilder.nodePanels.panelSummary',
    defaultMessage:
      '{rules, plural, =0 {Lists {source}.} one {Lists {source}, narrowed by # rule.} other {Lists {source}, narrowed by # rules.}}',
    description:
      'One line summarising a side panel in the list beneath its title. source is the phrase naming where its people come from, already lower case and written to sit mid-sentence; rules is how many filter rules narrow it.',
  },
});

const PANELS_CAPABILITY: SectionCapability = {
  fields: [PANELS],
  confirmClear: {
    title: nodePanelsMessages.clearTitle,
    description: nodePanelsMessages.clearDescription,
    confirmLabel: nodePanelsMessages.clearConfirm,
  },
};

/**
 * What a panel loses by leaving the interview's own network, in the words of
 * the rules it would lose. Shaped like every other capability's confirmation,
 * because it is the same kind of loss.
 *
 * Built from a formatter rather than kept as a module constant, because
 * `confirm` takes the words themselves: a dialog is opened from an event
 * handler, and there is no descriptor seam between here and the screen.
 */
const unanswerableRulesConfirm = (intl: IntlShape) => ({
  title: intl.formatMessage(nodePanelsMessages.unanswerableRulesClearTitle),
  description: intl.formatMessage(
    nodePanelsMessages.unanswerableRulesClearDescription,
  ),
  confirmLabel: intl.formatMessage(
    nodePanelsMessages.unanswerableRulesClearConfirm,
  ),
  cancelLabel: intl.formatMessage(commonMessages.cancel),
  intent: 'warning' as const,
  onConfirm: () => undefined,
});

const INCOMPLETE_PANEL = createMessageError(nodePanelsMessages.incompletePanel);

/**
 * The cap is the screen's, not the schema's: `panelSchema` accepts any number
 * of panels, so a protocol authored elsewhere can arrive holding more than fit
 * beside an interview. Hiding the add button said nothing about the ones
 * already there — the stage opened, rendered all of them, and saved them
 * straight back — so the researcher kept a stage this builder would not let
 * them rebuild, and Architect (which caps the same list at two and shows only
 * the first two) would not show them at all.
 *
 * Refused rather than trimmed: deleting a panel a researcher wrote is their
 * decision, and each one on screen has a delete beside it.
 */
const TOO_MANY_PANELS = createMessageError(nodePanelsMessages.tooManyPanels);

const ResourcePicker = AssetPickerField;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasTranslatedText = (value: unknown): boolean =>
  Object.values(asLocalizedString(value) ?? {}).some(
    (text) => text.trim() !== '',
  );

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/** Which rules a panel's filter may be about, given where it reads from. */
type PanelRuleSetVariant = Extract<
  RuleSetVariant,
  'interviewNetworkPanel' | 'externalDataPanel'
>;

const panelRuleSetVariant = (dataSource: string): PanelRuleSetVariant =>
  dataSource === INTERVIEW_NETWORK
    ? 'interviewNetworkPanel'
    : 'externalDataPanel';

/**
 * The attributes that the rows of a panel's data file carry: those of the
 * stage's node type `nodeType` that a column is mapped to. A panel's filter
 * reads those rows, so its rules may be about these attributes only
 * (`DataFileRowAttributesProvider`).
 *
 * `undefined` for a panel over the interview's own network, while the stage
 * has no node type, and while the panel has no mapping yet: the automatic
 * mapping writes one once the file has been read
 * (`useMaintainedColumnMapping`), and nothing is judged before then.
 */
const panelDataFileRows = (
  dataSource: string,
  mapping: unknown,
  nodeType: string | undefined,
): DataFileRowAttributes | undefined => {
  const entries = readColumnMapping(mapping);
  return dataSource === INTERVIEW_NETWORK ||
    nodeType === undefined ||
    entries === undefined
    ? undefined
    : {
        nodeType,
        attributes: new Set(entries.map(({ variable }) => variable)),
      };
};

/**
 * What one resource a panel may name is, wherever the editor holds it.
 *
 * Both places a resource this panel may legally name exists are consulted. A
 * network imported in this edit is not in the manifest yet — it is promoted
 * with the stage's save — so a manifest-only lookup would call a file the
 * researcher had just imported one this protocol does not have. `undefined` is
 * for an id in NEITHER: a resource a collaborator deleted, or one discarded
 * here.
 *
 * Both shapes are the host's own answer about a resource — the manifest entry
 * it promotes and the descriptor it hands out for a staged one — so this
 * reads the kind and the name off whichever of them holds this id.
 */
type PanelSource = Readonly<{ name: string; kind: ResourceKind }>;

const panelSource = (
  dataSource: string,
  assets: Readonly<Record<string, Asset>>,
  staged: readonly ResourceDescriptor[],
): PanelSource | undefined => {
  const committed = assets[dataSource];
  if (committed !== undefined) {
    return { name: committed.name, kind: committed.type };
  }
  const stagedResource = staged.find((resource) => resource.id === dataSource);
  return stagedResource === undefined
    ? undefined
    : { name: Redacted.value(stagedResource.name), kind: stagedResource.kind };
};

/**
 * The rules that can actually refuse a save.
 *
 * A row cannot refuse anything, and a panel missing its title
 * or its source reaches the schema as `stages.N.panels.0.title` — a path,
 * rather than the section the researcher is looking at. An EMPTY list passes:
 * a stage with no panels is the norm, and the capability switch is what says
 * so.
 *
 * The source's KIND is judged here for the same reason. The picker refuses a
 * resource of the wrong kind when one is CHOSEN, but a stage authored
 * elsewhere never went through the picker, and the protocol schema says nothing
 * about a panel's `dataSource` kind — it checks a `NameGeneratorRoster`'s and
 * stops there. So a panel pointing at an image, a recording or a map layer
 * saves, and the interview tells the participant the external data is
 * unavailable. Held to the same rule the picker keeps
 * (`acceptsResourceKind`), against the same kind the field is mounted with,
 * so a researcher cannot be refused for something the picker would have
 * offered.
 */
function usePanelsValidation() {
  const protocolContext = useProtocolContext();
  const { staged } = useStagedResources();
  const resolve = useLatest((dataSource: string): PanelSource | undefined =>
    panelSource(dataSource, protocolContext.assets, staged),
  );

  return useMemo(
    () => ({
      custom: messageRuleValidation([
        (value: unknown) =>
          rowsOf(value).length > MAX_PANELS ? TOO_MANY_PANELS : undefined,
        (value: unknown) =>
          rowsOf(value).every(
            (panel) =>
              hasTranslatedText(panel.title) &&
              typeof panel.dataSource === 'string' &&
              panel.dataSource !== '',
          )
            ? undefined
            : INCOMPLETE_PANEL,
        (value: unknown) =>
          rowsOf(value).every((panel) => {
            const dataSource = asString(panel.dataSource);
            if (dataSource === undefined || dataSource === INTERVIEW_NETWORK) {
              return true;
            }
            const source = resolve()(dataSource);
            return (
              source === undefined ||
              acceptsResourceKind(PANEL_SOURCE_KIND, source.kind)
            );
          })
            ? undefined
            : SOURCE_NOT_NETWORK,
      ]),
    }),
    [resolve],
  );
}

/**
 * What a panel's source is, in the one place the picker and the refusal both
 * read it from, so the field cannot accept what the refusal rejects.
 */
const PANEL_SOURCE_KIND = 'network' as const;

const SOURCE_NOT_NETWORK = createMessageError(
  nodePanelsMessages.sourceNotNetwork,
);

/**
 * The lists of people shown beside a name generator.
 *
 * Each panel names a source — the interview's own network so far, or a network
 * file the researcher imported — and may narrow it with the same filter rules
 * every other part of the builder uses, so a researcher who has filtered a
 * stage already knows how to filter a panel.
 *
 * Optional, like every capability: a stage with no panels asks the participant
 * to name people from memory, which is the norm. Switching the capability off
 * destroys the panels and their rules, which is why the switch asks first.
 */
export default function NodePanelsSection() {
  const intl = useAppIntl();
  const subject = useStageSubject('node');
  // A panel's filter asks about a node type, and its rules are chosen from
  // that type's attributes — so until the stage says what it works with there
  // is nothing for a panel to be about, and offering rules over an empty
  // codebook would be offering nothing at all.
  const waiting = subject === undefined;
  const panelsValidation = usePanelsValidation();

  return (
    <BuilderSection
      sectionKey="side-panels"
      title={intl.formatMessage(nodePanelsMessages.title)}
      description={intl.formatMessage(
        waiting
          ? nodePanelsMessages.waitingDescription
          : nodePanelsMessages.description,
      )}
      disabled={waiting}
      capability={PANELS_CAPABILITY}
    >
      <RowList config={PANEL_ROWS}>
        <Field<typeof ArrayField<RowValues>>
          name={PANELS}
          label={intl.formatMessage(nodePanelsMessages.fieldLabel)}
          component={ArrayField}
          getId={rowId}
          addButtonLabel={intl.formatMessage(nodePanelsMessages.addLabel)}
          itemLabel={nodePanelsMessages.itemNoun}
          emptyStateMessage={intl.formatMessage(nodePanelsMessages.emptyState)}
          itemComponent={RowListItem}
          editorComponent={RowDialog}
          itemTemplate={rowTemplate(newPanel)}
          maxItems={MAX_PANELS}
          sortable
          {...panelsValidation}
        />
      </RowList>
    </BuilderSection>
  );
}

/**
 * A panel starts on the interview's own network, which is what all but a
 * handful of panels are for — and is the one source that is always there, so
 * a half-configured panel still describes something real.
 */
const newPanel = () => ({ dataSource: INTERVIEW_NETWORK });

/**
 * Everything about this list that is not the field's own: what one panel reads
 * as when its dialog is closed, and the fields the dialog holds.
 *
 * A module constant, because nothing in it varies with the stage — see
 * `RowListConfig` for why an identity that moved would cost the researcher the
 * dialog they had open.
 */
const PANEL_ROWS: RowListConfig = {
  Preview: PanelPreview,
  Editor: PanelEditor,
  addTitle: nodePanelsMessages.addTitle,
  editTitle: nodePanelsMessages.editTitle,
  formId: 'panel-editor',
  name: PANELS,
  beforeSave: withPanelColumnMapping,
  normalize: (row) => withoutAbsentEntries(row),
};

/**
 * One panel: what it is called, who it lists, and which of them it shows.
 *
 * Rendered inside the shared list's row dialog, so its controls are ordinary
 * connected fields of THAT form — the panel is committed whole when the dialog
 * saves, and no part of it is ever registered on the stage.
 */
function PanelEditor({ item, editIndex }: RowEditorProps) {
  const intl = useAppIntl();
  /**
   * Which panel this is, counting from one, for the source control's label.
   *
   * A stage holds two panels at most and their controls are otherwise
   * identical, so the number is what tells them apart — to anyone reading the
   * label and to anyone hearing it. A row being ADDED has no committed index
   * yet, and takes the position it is about to occupy.
   */
  const committedPanels = useStageValue(PANELS);
  const position =
    (editIndex ??
      (Array.isArray(committedPanels) ? committedPanels.length : 0)) + 1;
  const dataSource =
    asString(useRowValue('dataSource') ?? item.dataSource) ?? INTERVIEW_NETWORK;
  /**
   * The source the row was OPENED on, which is the only thing the picker's
   * starting value may be — the same reading every other field here takes of
   * `item`.
   *
   * A field's `initialValue` is half of what "has the researcher changed
   * anything?" is asked of, and the dialog asks it before every dismissal.
   * Given the LIVE source, it moves to whatever the researcher just chose, the
   * field re-registers, and the choice becomes its own baseline: Cancel,
   * Escape, the close button and a click outside all then close without asking,
   * and a source switch the researcher never saved goes with them unremarked.
   * The live value is for what the row RENDERS — which rules a filter may
   * offer, and the question asked when a file supersedes the interview's own
   * network — and for nothing else.
   */
  const openedDataSource = asString(item.dataSource) ?? INTERVIEW_NETWORK;
  // What this panel's filter is narrowing, which is what decides the rules it
  // may offer and hold. Read from the LIVE source: switching to an imported
  // file changes what the rules can ask about the moment it is switched.
  const panelVariant = panelRuleSetVariant(dataSource);
  const dataFileRows = usePanelDataFileRows(
    dataSource,
    useRowValue(COLUMN_MAPPING) ?? item.columnMapping,
  );
  const filterValidation = useRowFilterValidation(panelVariant, dataFileRows);
  const { hasRules, requestFilterOpenChange } = useRowFilterCapability(
    item.filter,
    PANEL_FILTER_CLEAR_WORDS,
  );
  useUnanswerableRulesClearedWithSource(dataSource);

  return (
    <>
      {/*
        A titled group rather than bare fields, so the two things every panel
        must settle read as a pair with a name, and the filter below reads as
        the second of two groups rather than the only one. Not toggleable:
        neither field is optional, so there is nothing here to switch off.
      */}
      <Section
        title={intl.formatMessage(nodePanelsMessages.configurationGroupTitle)}
        description={intl.formatMessage(
          nodePanelsMessages.configurationGroupDescription,
        )}
      >
        <Field<typeof LocalizedInputField>
          name="title"
          component={LocalizedInputField}
          dynamicValues="stageText"
          label={intl.formatMessage(nodePanelsMessages.panelTitleLabel)}
          hint={intl.formatMessage(nodePanelsMessages.panelTitleHint)}
          initialValue={asLocalizedString(item.title)}
          required={PANEL_TITLE_REQUIRED}
        />
        <Field<typeof ResourcePicker>
          name="dataSource"
          component={ResourcePicker}
          label={intl.formatMessage(nodePanelsMessages.sourceLabel, {
            position,
          })}
          hint={intl.formatMessage(nodePanelsMessages.sourceHint)}
          kind={PANEL_SOURCE_KIND}
          canUseExisting
          initialValue={openedDataSource}
          required={PANEL_SOURCE_REQUIRED}
        />
      </Section>
      {dataSource !== INTERVIEW_NETWORK && (
        <PanelColumnMapping
          resourceId={dataSource}
          panelId={asString(item.id)}
          openedDataSource={openedDataSource}
          openedMapping={item.columnMapping}
        />
      )}
      <Section
        title={intl.formatMessage(nodePanelsMessages.filterGroupTitle)}
        description={intl.formatMessage(
          nodePanelsMessages.filterGroupDescription,
        )}
        // A filter is optional and most panels have none — an unfiltered panel
        // lists everyone, which is what its absence means — so it is a
        // capability like every other one in this builder rather than an empty
        // rule builder every panel opens on. Architect narrows it the same way
        // (`sections/fields/NetworkFilter.tsx`).
        toggleable
        defaultOpen={hasRules}
        onOpenChange={requestFilterOpenChange}
      >
        <DataFileRowAttributesProvider value={dataFileRows}>
          <Field<typeof FilterRuleSetField>
            name="filter"
            component={FilterRuleSetField}
            label={intl.formatMessage(nodePanelsMessages.filterRulesLabel)}
            hint={intl.formatMessage(nodePanelsMessages.filterRulesHint)}
            variant={panelVariant}
            initialValue={isRuleSetValue(item.filter) ? item.filter : undefined}
            {...filterValidation}
          />
        </DataFileRowAttributesProvider>
      </Section>
    </>
  );
}

/** `panelDataFileRows` for the panel whose dialog is open. */
function usePanelDataFileRows(
  dataSource: string,
  mapping: unknown,
): DataFileRowAttributes | undefined {
  const subject = useStageSubject('node');
  const nodeType = subject?.entity === 'node' ? subject.type : undefined;
  return useMemo(
    () => panelDataFileRows(dataSource, mapping, nodeType),
    [dataSource, mapping, nodeType],
  );
}

/**
 * The `beforeSave` of a side-panel row: a panel that lists the interview's
 * own network has no column mapping, which the schema refuses there. A panel
 * that lists a data file keeps the mapping made in its dialog, whose rule
 * (`useColumnMappingRule`) refuses the save until there is one.
 */
function withPanelColumnMapping(row: RowValues): RowSaveOutcome {
  const dataSource = asString(row.dataSource);
  if (dataSource !== undefined && dataSource !== INTERVIEW_NETWORK) {
    return { row };
  }
  const { [COLUMN_MAPPING]: _mapping, ...withoutMapping } = row;
  return { row: withoutMapping };
}

/**
 * Which attribute of the stage's node type stores each column of the panel's
 * data file: the same table as a roster stage's (`ColumnMappingField`), kept
 * in step with the panel's file and the stage's node type
 * (`useMaintainedColumnMapping`).
 */
function PanelColumnMapping({
  resourceId,
  panelId,
  openedDataSource,
  openedMapping,
}: Readonly<{
  resourceId: string;
  /** The panel's id; undefined for a panel that has not been saved yet. */
  panelId: string | undefined;
  openedDataSource: string;
  openedMapping: unknown;
}>) {
  const intl = useAppIntl();
  const storeApi = useContext(FormStoreContext);
  const { readOnly } = useStageEditorForm();
  const subject = useStageSubject('node');
  const protocolContext = useProtocolContext();
  const typeName = nodeTypeName(protocolContext, subject) ?? '';
  const { columns, problem } = useDataFileColumns(resourceId);
  const mapping = useRowValue(COLUMN_MAPPING) ?? openedMapping;
  const write = useCallback(
    (next: ColumnMappingEntry[]) => {
      storeApi?.getState().setFieldValue(COLUMN_MAPPING, next);
    },
    [storeApi],
  );
  const mappingIsCurrent = useMaintainedColumnMapping({
    resourceId,
    mappedFor: openedDataSource,
    subject,
    columns,
    mapping,
    readOnly,
    write,
  });
  const mappingRule = useColumnMappingRule({
    resourceId,
    subject,
    columns,
    problem,
    mappingIsCurrent,
  });
  const validation = useMemo(
    () => ({ custom: messageRuleValidation([mappingRule]) }),
    [mappingRule],
  );
  const initialValue = useMemo(
    () => readColumnMapping(openedMapping)?.map((entry) => ({ ...entry })),
    [openedMapping],
  );
  const owner = useMemo<ColumnMappingOwner>(
    () => ({ kind: 'panel', panelId }),
    [panelId],
  );

  return (
    <Section
      title={intl.formatMessage(nodePanelsMessages.columnsGroupTitle)}
      description={intl.formatMessage(
        nodePanelsMessages.columnsGroupDescription,
        { type: typeName },
      )}
    >
      {problem !== undefined && (
        <Alert variant="warning" className="mb-6">
          <AlertTitle>
            {intl.formatMessage(nodePanelsMessages.fileUnreadableTitle)}
          </AlertTitle>
          <AlertDescription>
            {formatMessageError(problem, intl) ?? problem}
          </AlertDescription>
        </Alert>
      )}
      <Field<typeof ColumnMappingField>
        name={COLUMN_MAPPING}
        label={intl.formatMessage(nodePanelsMessages.columnsGroupTitle)}
        labelHidden
        component={ColumnMappingField}
        columns={columns}
        subject={subject}
        resourceId={resourceId}
        owner={owner}
        initialValue={initialValue}
        {...validation}
      />
    </Section>
  );
}

/**
 * The two refusals a panel's own controls can earn, encoded rather than
 * formatted: `required` crosses `Field`'s string-only contract, and
 * `FieldErrors` decodes it in the reader's own language where it is shown.
 */
const PANEL_TITLE_REQUIRED = createMessageError(
  nodePanelsMessages.panelTitleRequired,
);
const PANEL_SOURCE_REQUIRED = createMessageError(
  nodePanelsMessages.sourceRequired,
);

/**
 * What switching a panel's filter off destroys, in its own words. Asked by
 * the switch every row's filter shares (`useRowFilterCapability`).
 */
const PANEL_FILTER_CLEAR_WORDS: RowFilterClearWords = {
  title: nodePanelsMessages.filterClearTitle,
  description: nodePanelsMessages.filterClearDescription,
  confirmLabel: nodePanelsMessages.filterClearConfirm,
};

/**
 * Asks about the rules an imported network cannot answer, the moment the panel
 * stops reading the interview.
 *
 * A rule about connections, or about the participant themselves, is a question
 * about the interview the participant is doing; an imported file is not part
 * of it — the interview filters its rows with no edges and a stand-in ego — so
 * such a rule can never match and the panel silently shows nobody. The schema
 * accepts an ego rule there, the interview does not report either, and the
 * researcher finds out from an empty panel mid-study — so the panel cannot be
 * left in that state.
 *
 * Which leaves two answers, and the researcher picks: delete the rules, or
 * keep them and go on reading the interview. Confirmed rather than done —
 * rules a researcher authored are a real loss, the same reason switching this
 * whole section off asks first — and REVERSED rather than half-applied on
 * refusal, because "keep my rules" and "use this file" cannot both be true.
 *
 * Only on a CHANGE the researcher made. The value also "changes" from
 * unregistered to its committed value on the field's first render, and asking
 * there would interrogate a panel that was merely opened.
 */
function useUnanswerableRulesClearedWithSource(dataSource: string): void {
  const intl = useAppIntl();
  const storeApi = useContext(FormStoreContext);
  const { confirm } = useDialog();
  const previous = useRef(dataSource);

  useEffect(() => {
    const wasUsingInterview = previous.current === INTERVIEW_NETWORK;
    previous.current = dataSource;
    if (!wasUsingInterview || dataSource === INTERVIEW_NETWORK) {
      return undefined;
    }
    if (storeApi === undefined) return undefined;

    const state = storeApi.getState();
    const filter = state.hasValue('filter')
      ? state.getValue('filter')
      : undefined;
    const remaining = withoutUnanswerableRules(filter);
    if (remaining === filter) return undefined;

    // Read afresh inside the answer: the dialog is open for as long as the
    // researcher takes, and the row's store is live behind it.
    let abandoned = false;
    void (async () => {
      const confirmed = await confirm(unanswerableRulesConfirm(intl));
      if (abandoned) return;
      if (confirmed === true) {
        storeApi.getState().setFieldValue('filter', remaining);
        return;
      }
      // The source goes back, and `previous` with it, so putting it back does
      // not read as a fresh change and ask again.
      previous.current = INTERVIEW_NETWORK;
      storeApi.getState().setFieldValue('dataSource', INTERVIEW_NETWORK);
    })();

    return () => {
      abandoned = true;
    };
  }, [confirm, dataSource, intl, storeApi]);
}

/**
 * The same rule set with every rule an imported file cannot answer taken out
 * of it.
 *
 * Which those are is `RULE_SET_TARGETS`' answer for a panel over imported
 * data, not a list repeated here: the one place that says what such a panel's
 * rules may be about is also what decides which of the ones it holds have to
 * go, so the two can never disagree.
 */
function withoutUnanswerableRules(filter: FieldValue): FieldValue {
  if (!isRecord(filter)) return filter;
  const answerable = new Set<string>(ruleSetTargets('externalDataPanel'));
  const rules = ruleSetRules(filter);
  const kept = rules.filter(
    (rule) => typeof rule.type !== 'string' || answerable.has(rule.type),
  );
  if (kept.length === rules.length) return filter;
  // An empty rule set is not a filter the schema accepts, so a panel left with
  // no rules has no filter at all.
  return kept.length === 0 ? undefined : { ...filter, rules: kept };
}

/** How one panel reads in the list when its dialog is closed. */
function PanelPreview({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const { staged } = useStagedResources();
  const localize = useLocalizedText();
  const title = localize(item.title);
  const dataSource = asString(item.dataSource) ?? INTERVIEW_NETWORK;
  const rules = ruleSetRules(item.filter).length;
  // The imported file's own name, which the researcher gave it, or one of two
  // phrases about it. All three are the same argument of one sentence, so the
  // sentence is a single message with a plural rather than three fragments
  // joined in English word order. `panelSource` is what looks the file up, and
  // the missing phrase is what it having no answer reads as.
  const source =
    dataSource === INTERVIEW_NETWORK
      ? intl.formatMessage(nodePanelsMessages.interviewSource)
      : (panelSource(dataSource, protocolContext.assets, staged)?.name ??
        intl.formatMessage(nodePanelsMessages.missingSource));

  return (
    <div className="flex flex-col gap-2">
      {title.text === '' ? (
        <p className="m-0 font-bold">
          {intl.formatMessage(nodePanelsMessages.untitledPanel)}
        </p>
      ) : (
        <DynamicTextPreview
          value={item.title}
          markdown={false}
          render={<p className="m-0 font-bold" />}
        />
      )}
      <p className="m-0 text-sm text-current/70">
        {intl.formatMessage(nodePanelsMessages.panelSummary, { rules, source })}
      </p>
    </div>
  );
}
