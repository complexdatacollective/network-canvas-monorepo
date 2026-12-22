import {
  createMessageError,
  defineMessages,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';

import AssetPickerField from '../../../fields/AssetPickerField.tsx';
import { LocalizedInputField } from '../../../fields/LocalizedStringField.tsx';
import { useDefaultLanguageTextRule } from '../../../form/defaultLanguageText.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import { nodePanelsMessages } from '../../../sections/panels/NodePanelsSection.tsx';
import CardPropertiesField from './CardPropertiesField.tsx';
import RosterColumnMapping from './RosterColumnMapping.tsx';
import { DATA_SOURCE, useRosterColumns } from './rosterColumns.ts';
import SearchOptionsSection from './SearchOptionsSection.tsx';
import SortOptionsSection from './SortOptionsSection.tsx';

/**
 * A roster lists people out of an imported network file, so this field takes
 * the same kind a side panel's own external source does.
 */
const ROSTER_SOURCE_KIND = 'network' as const;

/** Where a roster stage keeps the heading above the people it offers. */
const PANEL_TITLE_FIELD = 'panelTitle';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.externalDataSource.title',
    defaultMessage: 'Roster configuration',
    description:
      'Heading of the section of a roster stage in which the researcher writes the title of the panel that lists the people, chooses the data file that the stage lists people from, and maps the columns of the file to attributes. A roster is a list of people imported from a data file rather than named by the participant.',
  },
  description: {
    id: 'protocolBuilder.externalDataSource.description',
    defaultMessage:
      'Configure the title of the roster panel, and the network data file that supplies its nodes.',
    description:
      'Description of the “Roster configuration” section. A stage is one step of an interview.',
  },
  panelTitleHint: {
    id: 'protocolBuilder.rosterPanel.panelTitleHint',
    defaultMessage:
      'Shown above the list of people participants can add to their network.',
    description: 'Guidance under the box holding the roster panel’s title.',
  },
  fieldLabel: {
    id: 'protocolBuilder.externalDataSource.fieldLabel',
    defaultMessage: 'Roster data source',
    description:
      'Label of the control choosing which imported data file the roster lists people from.',
  },
  fieldHint: {
    id: 'protocolBuilder.externalDataSource.fieldHint',
    defaultMessage:
      'This stage needs a source of nodes to populate the roster. Select a network data file to use.',
    description:
      'Guidance under the roster data-file control. A stage is one step of an interview.',
  },
  fieldRequired: {
    id: 'protocolBuilder.externalDataSource.fieldRequired',
    defaultMessage: 'Choose the data file this roster lists people from.',
    description:
      'Refusal shown when a researcher saves a roster stage without choosing a data file, which leaves the stage with nobody to offer.',
  },
  unreadableTitle: {
    id: 'protocolBuilder.externalDataSource.unreadableTitle',
    defaultMessage: 'This data file could not be read',
    description:
      'Warning heading shown when the chosen data file could not be opened. The reason underneath comes from the application hosting this editor.',
  },
  noColumnsTitle: {
    id: 'protocolBuilder.externalDataSource.noColumnsTitle',
    defaultMessage: 'This data file has no columns',
    description:
      'Warning heading shown when the chosen data file was read and it has no columns at all. A column is one field that the file records about each person.',
  },
  noColumnsDescription: {
    id: 'protocolBuilder.externalDataSource.noColumnsDescription',
    defaultMessage:
      'The data file has no columns, so there is nothing to show on a card, sort by, or search. Check that the file is formatted as Network Canvas expects.',
    description:
      'Warning body shown when the chosen data file has no columns, naming the three things that the rest of the stage would have chosen from them. Network Canvas is the product name and is not translated.',
  },
});

const PANEL_TITLE_REQUIRED = createMessageError(
  nodePanelsMessages.panelTitleRequired,
);

const CHOOSE_A_FILE = createMessageError(messages.fieldRequired);

/**
 * The heading above the people a roster offers, where those people come from,
 * and which attribute of the stage's node type stores each column of that file
 * (`RosterColumnMapping`).
 *
 * The roster IS the stage's one panel, so it has a title like a name
 * generator's side panel. The stage has nothing to show without a data file,
 * so the file is required rather than an optional capability. The
 * attributes shown on the cards, and the optional sorting and search
 * subsections, are chosen from those that its columns are mapped to.
 *
 * The file is read through the resource gateway, and this section says when
 * it cannot be read or has no columns.
 */
export default function ExternalDataSourceSection() {
  const intl = useAppIntl();
  const columns = useRosterColumns();
  const defaultLanguageText = useDefaultLanguageTextRule(PANEL_TITLE_REQUIRED);

  return (
    <BuilderSection
      sectionKey="roster-source"
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description)}
    >
      <Field<typeof LocalizedInputField>
        name={PANEL_TITLE_FIELD}
        component={LocalizedInputField}
        dynamicValues="stageText"
        label={intl.formatMessage(nodePanelsMessages.panelTitleLabel)}
        hint={intl.formatMessage(messages.panelTitleHint)}
        required={PANEL_TITLE_REQUIRED}
        {...(defaultLanguageText !== undefined && {
          custom: defaultLanguageText,
        })}
      />
      <Field<typeof AssetPickerField>
        name={DATA_SOURCE}
        component={AssetPickerField}
        label={intl.formatMessage(messages.fieldLabel)}
        hint={intl.formatMessage(messages.fieldHint)}
        kind={ROSTER_SOURCE_KIND}
        required={CHOOSE_A_FILE}
      />
      {columns.problem !== undefined && (
        <Alert variant="warning" className="my-7">
          <AlertTitle>
            {intl.formatMessage(messages.unreadableTitle)}
          </AlertTitle>
          {/*
            The gateway's own words, decoded where they are read: a failure
            message crosses a string-only contract, so an adapter that encoded
            a descriptor gets it back in the reader's language, and a host that
            wrote a plain sentence gets exactly that sentence.
          */}
          <AlertDescription>
            {formatMessageError(columns.problem, intl) ?? columns.problem}
          </AlertDescription>
        </Alert>
      )}
      {/*
        Said only about a file that was actually read. `columns` is
        `undefined` until then — nothing chosen, still reading, or unreadable
        — and an EMPTY list is the file's own answer, which is what this warns
        about.
      */}
      {columns.columns?.length === 0 && (
        <Alert variant="warning" className="my-7">
          <AlertTitle>{intl.formatMessage(messages.noColumnsTitle)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.noColumnsDescription)}
          </AlertDescription>
        </Alert>
      )}
      <RosterColumnMapping />
      <CardPropertiesField />
      <SortOptionsSection />
      <SearchOptionsSection />
    </BuilderSection>
  );
}
