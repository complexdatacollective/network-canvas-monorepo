import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';

import LayoutModeField from '../../../fields/LayoutModeField.tsx';
import LayoutPickerField from '../../../fields/LayoutPickerField.tsx';
import UnreachableLayoutAlert, {
  useUnreachableLayoutTypes,
} from '../../../fields/UnreachableLayoutAlert.tsx';
import { REQUIRED } from '../../../form/requiredField.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import { canvasBehavioursMessages } from '../../../sections/canvas-behaviours/canvasBehavioursMessages.ts';
import type { StageSection } from '../../defineStageEditor.tsx';
import { useDraftSociogram } from './useDraftSociogram.ts';

const LAYOUT_FIELD = 'layout';
const AUTOMATIC_LAYOUT_FIELD = 'behaviours.automaticLayout';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.sociogram.layoutTitle',
    defaultMessage: 'Layout',
    description:
      'Heading of the sociogram stage section choosing the layout that stores where the participant places each node, and how the stage arranges nodes when it opens. A layout is a named set of positions in the codebook. Also names the section in the editor outline and to assistive technology.',
  },
  description: {
    id: 'protocolBuilder.sociogram.layoutDescription',
    defaultMessage:
      'Choose where this stage stores node positions, and how nodes are arranged when this stage opens.',
    description:
      'Description of the sociogram stage section choosing its layout and its layout mode. A stage is one step of an interview. A layout is a named set of node positions in the codebook.',
  },
  label: {
    id: 'protocolBuilder.sociogram.layoutLabel',
    defaultMessage: 'Select a layout attribute',
    description:
      'Label of the control choosing the layout of the codebook that this sociogram stage stores node positions in. A layout is a named set of node positions.',
  },
  hint: {
    id: 'protocolBuilder.sociogram.layoutHint',
    defaultMessage:
      'The layout attribute stores the position of each node on the screen. Choose the same attribute on later stages to keep the positions that the participant gave the nodes, or choose a different layout to arrange the nodes differently.',
    description:
      'Guidance under the layout control of the sociogram stage, read by the researcher designing the stage. A layout is a named set of node positions in the codebook. Choosing the same layout on several stages of an interview keeps the positions that the participant gave the nodes; choosing different layouts lets the stages arrange the nodes differently.',
  },
});

function SociogramLayoutSection() {
  const intl = useAppIntl();
  const draft = useDraftSociogram();
  const unreachable = useUnreachableLayoutTypes(draft);

  return (
    <BuilderSection
      sectionKey="sociogram-layout"
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description)}
    >
      <Field<typeof LayoutPickerField>
        name={LAYOUT_FIELD}
        component={LayoutPickerField}
        label={intl.formatMessage(messages.label)}
        hint={intl.formatMessage(messages.hint)}
        required={REQUIRED}
      />
      {draft?.type === 'Sociogram' && (
        <UnreachableLayoutAlert
          layoutId={draft.layout}
          nodeTypes={unreachable}
          stageType="Sociogram"
        />
      )}
      <Field<typeof LayoutModeField>
        name={AUTOMATIC_LAYOUT_FIELD}
        component={LayoutModeField}
        label={intl.formatMessage(canvasBehavioursMessages.layoutModeLabel)}
        hint={intl.formatMessage(canvasBehavioursMessages.layoutModeHint)}
      />
    </BuilderSection>
  );
}

/**
 * The layout every prompt of a sociogram places nodes in, and how the stage
 * arranges nodes when it opens.
 *
 * `behaviours.automaticLayout` is the only behaviour a sociogram has. An absent
 * value is Manual mode rather than Automatic: opting a protocol into a force
 * simulation nobody asked for would change what its participants see.
 */
export const sociogramLayout = (): StageSection => () => (
  <SociogramLayoutSection />
);
