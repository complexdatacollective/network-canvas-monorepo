import { ArrowRight } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Pattern } from '@codaco/art';
import { Badge } from '@codaco/fresco-ui/Badge';

import type { ProtocolRowItem } from '../library/useProtocolRows';
import { captureFocus } from '../useLeaving';
import Tile from './Tile';

const messages = defineMessages({
  continueEditing: {
    id: 'architect.home.cover.continueEditing',
    defaultMessage: 'Continue editing',
    description:
      'Small label above the name of a protocol, on the wide card of the start screen that opens the protocol that the researcher edited most recently.',
  },
});

type RecentTileProps = {
  protocol: ProtocolRowItem;
};

/** The protocol that was edited last, in the width of all the choices. */
const RecentTile = ({ protocol }: RecentTileProps) => {
  const intl = useAppIntl();
  const { name, meta, badges = [], onOpen } = protocol;
  return (
    <Tile
      lean={1}
      onClick={({ currentTarget }) => onOpen(captureFocus(currentTarget))}
      className="col-span-full items-center gap-[clamp(0.9rem,1.25cqw,1.4rem)]"
    >
      {/* The same picture as at the top of the open protocol. */}
      <span className="relative size-[clamp(2.75rem,min(4.4cqw,8cqh),4.5rem)] shrink-0 overflow-hidden rounded-2xl">
        <Pattern
          aria-hidden
          seed={name}
          className="absolute inset-0 size-full"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
        <span className="text-[clamp(0.8rem,0.98cqw,1.05rem)] leading-snug">
          {intl.formatMessage(messages.continueEditing)}
        </span>
        <span
          dir="auto"
          title={name}
          className="font-heading text-match-parent truncate text-[clamp(1.05rem,1.5cqw,1.6rem)] leading-[1.2] font-extrabold tracking-tight rtl:leading-[1.4]"
        >
          {name}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[clamp(0.8rem,0.98cqw,1.05rem)] leading-snug">
          {meta}
          {badges.map((badge) => (
            <Badge key={badge} size="sm" tone="neutral" appearance="outline">
              {badge}
            </Badge>
          ))}
        </span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-[clamp(1.4rem,1.9cqw,2rem)] shrink-0 stroke-[2.4] rtl:-scale-x-100"
      />
    </Tile>
  );
};

export default RecentTile;
