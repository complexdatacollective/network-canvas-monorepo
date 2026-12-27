'use client';

import { type Dispatch, type ReactNode, type SetStateAction } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Switch from '@codaco/fresco-ui/form/fields/ToggleField';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { FrescoExportOptions } from '~/schemas/export';

const messages = defineMessages({
  exportGraphMLFiles: {
    id: 'fresco.interviews.ExportOptionsView.exportGraphMLFiles',
    defaultMessage: 'Export GraphML Files',
    description:
      'Heading and accessible switch name for the GraphML option in the interview data export dialog; turning it on includes GraphML files in the export. GraphML is a file format name.',
  },
  graphMLIsTheMainFileFormatUsed: {
    id: 'fresco.interviews.ExportOptionsView.graphMLIsTheMainFileFormatUsed',
    defaultMessage:
      'GraphML is the main file format used by the Network Canvas software. GraphML files can be used to manually import your data into Server, and can be opened by many other pieces of network analysis software.',
    description:
      'Explanation under the GraphML option in the interview data export dialog. Network Canvas, Server and GraphML are product and format names.',
  },
  exportCSVFiles: {
    id: 'fresco.interviews.ExportOptionsView.exportCSVFiles',
    defaultMessage: 'Export CSV Files',
    description:
      'Heading and accessible switch name for the CSV option in the interview data export dialog; turning it on includes CSV files in the export. CSV is a file format name.',
  },
  cSVIsAWidelyUsedFormatFor: {
    id: 'fresco.interviews.ExportOptionsView.cSVIsAWidelyUsedFormatFor',
    defaultMessage:
      'CSV is a widely used format for storing network data, but this wider compatibility comes at the expense of robustness. If you enable this format, your networks will be exported as an <tag1>attribute list file</tag1> for each node type, an <tag2>edge list file</tag2> for each edge type, and an <tag3>ego attribute file</tag3> that also contains session data.',
    description:
      'Explanation under the CSV option in the interview data export dialog. The tag1, tag2 and tag3 elements make the three names of the files produced bold.',
  },
  screenLayoutCoordinatesLabel: {
    id: 'fresco.interviews.ExportOptionsView.useScreenLayoutCoordinates',
    defaultMessage: 'Use Screen Layout Coordinates',
    description:
      'Heading and accessible switch name for the option in the interview data export dialog that writes sociogram node positions as screen pixel values rather than normalized values.',
  },
  byDefaultInterviewerExportsSociogramNodeCoordinates: {
    id: 'fresco.interviews.ExportOptionsView.byDefaultInterviewerExportsSociogramNodeCoordinates',
    defaultMessage:
      'By default Interviewer exports sociogram node coordinates as normalized X/Y values (a number between 0 and 1 for each axis, with the origin in the top left). Enabling this option will store coordinates as screen space pixel values, with the same origin.',
    description:
      'Explanation under the screen layout coordinates option in the interview data export dialog. Interviewer is the name of the Network Canvas interview app; a sociogram is a stage where nodes are placed on a canvas.',
  },
  leaveOutTestInterviews: {
    id: 'fresco.interviews.ExportOptionsView.leaveOutTestInterviews',
    defaultMessage: 'Leave out test interviews',
    description:
      'Heading and accessible switch name for the option in the interview data export dialog that keeps test interviews out of the export.',
  },
  leaveOutTestInterviewsHint: {
    id: 'fresco.interviews.ExportOptionsView.leaveOutTestInterviewsHint',
    defaultMessage:
      'Test interviews contain data that Fresco generated, not answers from participants. If this option is on, the export does not include them, even if you selected them.',
    description:
      'Explanation under the option that leaves out test interviews in the interview data export dialog. Fresco is the name of the application.',
  },
  includeProtocolFiles: {
    id: 'fresco.interviews.ExportOptionsView.includeProtocolFiles',
    defaultMessage: 'Include protocol files',
    description:
      'Heading and accessible switch name for the option in the interview data export dialog that adds the protocol files to the export.',
  },
  includeProtocolFilesHint: {
    id: 'fresco.interviews.ExportOptionsView.includeProtocolFilesHint',
    defaultMessage:
      'Adds the .netcanvas file of each protocol version that the exported interviews used. <strong>Protocol files contain the values of any API keys that the protocol uses.</strong> Do not share an export that contains protocol files with people who must not have these keys.',
    description:
      'Explanation under the option that adds protocol files in the interview data export dialog. .netcanvas is a file name extension. The strong element makes the warning bold.',
  },
});

const sectionClasses = cx(
  'flex gap-4 p-4',
  '[&_div]:basis-[fit-content]',
  '[&_div:nth-child(2)]:flex [&_div:nth-child(2)]:items-center [&_div:nth-child(2)]:justify-center [&_div:nth-child(2)]:p-4',
);

const Option = ({
  name,
  description,
  value,
  onChange,
}: Readonly<{
  name: string;
  description: ReactNode;
  value: boolean;
  onChange: (value: boolean) => void;
}>) => (
  <div className={sectionClasses}>
    <div>
      <Heading level="h3" variant="all-caps" className="text-sm font-black">
        {name}
      </Heading>
      <Paragraph intent="smallText">{description}</Paragraph>
    </div>
    <div>
      <Switch
        aria-label={name}
        value={value}
        onChange={(next) => onChange(next ?? false)}
      />
    </div>
  </div>
);

const renderStrongChunks = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const ExportOptionsView = ({
  exportOptions,
  setExportOptions,
}: {
  exportOptions: FrescoExportOptions;
  setExportOptions: Dispatch<SetStateAction<FrescoExportOptions>>;
}) => {
  const intl = useAppIntl();

  const handleGraphMLSwitch = (value: boolean) => {
    // When turning off, if the other format is off, enable it
    if (exportOptions.exportGraphML && !exportOptions.exportCSV) {
      setExportOptions((prevState) => {
        const updatedOptions = {
          ...prevState,
          exportCSV: !exportOptions.exportCSV,
        };
        return updatedOptions;
      });
    }
    setExportOptions((prevState) => {
      const updatedOptions = {
        ...prevState,
        exportGraphML: value,
      };
      return updatedOptions;
    });
  };

  const handleCSVSwitch = (value: boolean) => {
    // When turning off, if the other format is off, enable it
    if (exportOptions.exportCSV && !exportOptions.exportGraphML) {
      setExportOptions((prevState) => {
        const updatedOptions = {
          ...prevState,
          exportGraphML: !exportOptions.exportGraphML,
        };
        return updatedOptions;
      });
    }
    setExportOptions((prevState) => {
      const updatedOptions = {
        ...prevState,
        exportCSV: value,
      };
      return updatedOptions;
    });
  };

  const handleScreenLayoutCoordinatesSwitch = (value: boolean) =>
    setExportOptions((prevState) => {
      const updatedOptions = {
        ...prevState,
        globalOptions: {
          ...prevState.globalOptions,
          useScreenLayoutCoordinates: value,
        },
      };
      return updatedOptions;
    });

  return (
    <div className="flex flex-col gap-4 overflow-y-auto">
      <Option
        name={intl.formatMessage(messages.exportGraphMLFiles)}
        description={intl.formatMessage(
          messages.graphMLIsTheMainFileFormatUsed,
        )}
        value={exportOptions.exportGraphML}
        onChange={handleGraphMLSwitch}
      />
      <Option
        name={intl.formatMessage(messages.exportCSVFiles)}
        description={intl.formatMessage(messages.cSVIsAWidelyUsedFormatFor, {
          tag1: renderStrongChunks,
          tag2: renderStrongChunks,
          tag3: renderStrongChunks,
        })}
        value={exportOptions.exportCSV}
        onChange={handleCSVSwitch}
      />
      <Option
        name={intl.formatMessage(messages.screenLayoutCoordinatesLabel)}
        description={intl.formatMessage(
          messages.byDefaultInterviewerExportsSociogramNodeCoordinates,
        )}
        value={exportOptions.globalOptions.useScreenLayoutCoordinates}
        onChange={handleScreenLayoutCoordinatesSwitch}
      />
      <Option
        name={intl.formatMessage(messages.leaveOutTestInterviews)}
        description={intl.formatMessage(messages.leaveOutTestInterviewsHint)}
        value={exportOptions.excludeTestInterviews ?? false}
        onChange={(excludeTestInterviews) =>
          setExportOptions((previous) => ({
            ...previous,
            excludeTestInterviews,
          }))
        }
      />
      <Option
        name={intl.formatMessage(messages.includeProtocolFiles)}
        description={intl.formatMessage(messages.includeProtocolFilesHint, {
          strong: renderStrongChunks,
        })}
        value={exportOptions.includeProtocolFiles ?? false}
        onChange={(includeProtocolFiles) =>
          setExportOptions((previous) => ({
            ...previous,
            includeProtocolFiles,
          }))
        }
      />
    </div>
  );
};

export default ExportOptionsView;
