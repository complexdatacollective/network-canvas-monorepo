'use client';

import type { ComponentProps } from 'react';

import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';

import TemplateGallery from './TemplateGallery';

/** Opens the draft of the protocol that is made from a template. */
export default function TemplatesScreen(
  props: Omit<ComponentProps<typeof TemplateGallery>, 'onCreated'>,
) {
  const router = useGuardedRouter();
  return (
    <TemplateGallery
      {...props}
      onCreated={(lineageId) =>
        void router.push(protocolPath(lineageId, 'draft', { page: 'stages' }))
      }
    />
  );
}
