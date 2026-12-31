import { useState } from 'react';

import { Pattern } from '@codaco/art';
import Heading from '@codaco/fresco-ui/typography/Heading';
import ProtocolDetailsCard from '@codaco/protocol-builder/details/ProtocolDetailsCard';
import { useEditorProtocol } from '@codaco/protocol-builder/host/EditorHostProvider';
import { useRunOnce } from '~/hooks/useRunOnce';
import { isPageMorphing } from '~/navigation/pageMorph';

import ProtocolPages from './ProjectNav/ProtocolPages';
import ReadOnlyBadge from './ProjectNav/ReadOnlyBadge';
import ProtocolStages from './ProtocolStages';
import { routeFocusTargetProps } from './RouteFocus';

const Protocol = () => {
  // Not where the bar of another page turns into the card.
  const [isMorphing] = useState(isPageMorphing);
  const isFirstMount = useRunOnce('protocol-summary-entrance') && !isMorphing;
  const name = useEditorProtocol((protocol) => protocol.name);
  return (
    <div className="mt-10 flex flex-col items-center">
      {/*
       * This route's visible identity is the editable protocol card and the
       * map of the stages, neither of which is a heading — so the page carried no
       * `<h1>` at all, and a keyboard user arriving from a stage editor or a
       * breadcrumb had nothing to land on but the top of the document. Named
       * after this route's own nav item.
       */}
      <Heading
        level="h1"
        className="sr-only"
        lang="en"
        {...routeFocusTargetProps}
      >
        {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
        {'Stages'}
      </Heading>
      <ProtocolDetailsCard
        background={
          <Pattern
            aria-hidden
            seed={name}
            className="absolute inset-0 size-full"
          />
        }
        animateEntrance={isFirstMount}
        status={<ReadOnlyBadge />}
        pages={<ProtocolPages />}
      />
      <ProtocolStages />
    </div>
  );
};

export default Protocol;
