import { AnimatePresence, motion } from 'motion/react';
import { useId, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { Tabs, TabsPanel } from '@codaco/fresco-ui/Tabs';
import { useMediaQuery } from '~/hooks/useMediaQuery';
import type { BundledTemplate } from '~/templates';

import { libraryMessages } from './library/libraryMessages';
import ProtocolsPanel from './library/ProtocolsPanel';
import type { ProtocolRowItem } from './library/useProtocolRows';
import Part from './Part';
import type { TemplateFeature } from './templates/templateFeatures';
import TemplateFilter from './templates/TemplateFilter';
import TemplateWall from './templates/TemplateWall';
import { useStartScreenMotion } from './useStartScreenMotion';

const messages = defineMessages({
  templates: {
    id: 'architect.home.templates.title',
    defaultMessage: 'Templates',
    description:
      'Tab of the start screen that shows the protocol templates that a researcher can start from. The other tab is “Your protocols”.',
  },
});

/** Where the filter and its count fit beside the tabs, with longer labels too. */
const FILTER_FITS = '(min-width: 900px)';

type MainPanelProps = {
  /** The saved protocols, once they have been read. */
  rows: ProtocolRowItem[];
  templates: BundledTemplate[];
  onUseTemplate: (template: BundledTemplate) => void;
};

/**
 * The researcher's own protocols and the bundled templates, each in a tab. The
 * tab that is open at first depends on whether there are any protocols. After
 * that only the researcher changes it.
 */
const MainPanel = ({ rows, templates, onUseTemplate }: MainPanelProps) => {
  const intl = useAppIntl();
  const protocolsLabelId = useId();
  const [tab, setTab] = useState(rows.length > 0 ? 'protocols' : 'templates');
  const [feature, setFeature] = useState<TemplateFeature | null>(null);
  // The first content waits for the container around it.
  const [entering, setEntering] = useState(true);
  const { group, rise } = useStartScreenMotion();
  const filterFits = useMediaQuery(FILTER_FITS, true);

  const filter = tab === 'templates' && (
    <Part key="filter" variants={rise(entering ? 0.3 : 0)}>
      <TemplateFilter
        templates={templates}
        feature={feature}
        onFeatureChange={setFeature}
      />
    </Part>
  );

  return (
    <MotionSurface
      variants={rise(0.1)}
      initial="hidden"
      animate="visible"
      spacing="none"
      noContainer
      className="laptop:h-full p-4"
    >
      <motion.div variants={rise(0.2)} className="laptop:h-full">
        <Tabs
          aria-label={'Protocols and templates'}
          layout="top"
          value={tab}
          onValueChange={(value) => {
            setTab(value);
            setEntering(false);
          }}
          tabs={[
            {
              value: 'protocols',
              label: (
                <span id={protocolsLabelId}>
                  {intl.formatMessage(libraryMessages.yourProtocols)}
                </span>
              ),
            },
            {
              value: 'templates',
              label: intl.formatMessage(messages.templates),
            },
          ]}
          headerEnd={<AnimatePresence>{filterFits && filter}</AnimatePresence>}
          className="laptop:h-full"
        >
          {/* One panel, which always belongs to the open tab: the content of
              the other tab leaves within it before its own content enters. */}
          <TabsPanel
            value={tab}
            className="laptop:min-h-0 mt-2 flex flex-col gap-4"
          >
            <AnimatePresence>{!filterFits && filter}</AnimatePresence>
            <AnimatePresence mode="wait">
              {tab === 'protocols' ? (
                <Part
                  key="protocols"
                  variants={rise(entering ? 0.3 : 0)}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <ProtocolsPanel rows={rows} labelledBy={protocolsLabelId} />
                </Part>
              ) : (
                // The cards of the wall animate themselves, with these labels.
                <Part
                  key="templates"
                  variants={group(entering ? 0.3 : 0)}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <TemplateWall
                    templates={templates}
                    feature={feature}
                    onUseTemplate={onUseTemplate}
                  />
                </Part>
              )}
            </AnimatePresence>
          </TabsPanel>
        </Tabs>
      </motion.div>
    </MotionSurface>
  );
};

export default MainPanel;
