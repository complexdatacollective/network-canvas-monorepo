import { FolderOpen } from 'lucide-react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import type { LibraryStatus } from '~/hooks/useProtocolLibrary';
import { cx } from '~/utils/cva';

import ProtocolsPanel from '../library/ProtocolsPanel';
import type { ProtocolRowItem } from '../library/useProtocolRows';
import { useStartScreenMotion } from '../useStartScreenMotion';
import { MEASURE } from './StartPage';
import StepHeader from './StepHeader';

const messages = defineMessages({
  openAProtocol: {
    id: 'architect.home.openStep.openAProtocol',
    defaultMessage: 'Open a protocol',
    description:
      'Title of the page of the start screen that lists the saved protocols. A button beside it opens a protocol file.',
  },
  chooseAFile: {
    id: 'architect.home.openStep.chooseAFile',
    defaultMessage: 'Choose a file',
    description:
      "Button on the page of the start screen that lists the saved protocols. It opens the computer's file picker to choose a protocol file (.netcanvas).",
  },
});

type OpenStepProps = {
  rows: ProtocolRowItem[];
  status: LibraryStatus;
  onReadAgain: () => void;
  onOpenFile: () => void;
  onBack: () => void;
};

/** The saved protocols, and the way to open one from a file. */
const OpenStep = ({
  rows,
  status,
  onReadAgain,
  onOpenFile,
  onBack,
}: OpenStepProps) => {
  const intl = useAppIntl();
  const titleId = useId();
  const { rise } = useStartScreenMotion();
  return (
    <div
      className={cx(
        MEASURE,
        // On a phone the page scrolls, and not the list in it.
        'tablet-portrait:h-full tablet-portrait:min-h-160 tablet-landscape:min-h-116 flex min-h-full flex-col gap-[2.6cqh] pt-30 pb-24',
      )}
    >
      <StepHeader
        id={titleId}
        title={intl.formatMessage(messages.openAProtocol)}
        onBack={onBack}
      >
        <Button color="primary" icon={<FolderOpen />} onClick={onOpenFile}>
          {intl.formatMessage(messages.chooseAFile)}
        </Button>
      </StepHeader>
      <MotionSurface
        variants={rise(0.2)}
        initial="hidden"
        animate="visible"
        spacing="none"
        noContainer
        className="flex min-h-0 flex-1 flex-col p-4"
      >
        <ProtocolsPanel
          rows={rows}
          status={status}
          onReadAgain={onReadAgain}
          labelledBy={titleId}
        />
      </MotionSurface>
    </div>
  );
};

export default OpenStep;
