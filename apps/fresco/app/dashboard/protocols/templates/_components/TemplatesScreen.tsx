'use client';

import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';

import { protocolPath } from '~/lib/protocol-editing/paths';

import TemplateGallery from './TemplateGallery';

/** Opens the draft of the protocol that is made from a template. */
export default function TemplatesScreen(
  props: Omit<ComponentProps<typeof TemplateGallery>, 'onCreated'>,
) {
  const router = useRouter();
  return (
    <TemplateGallery
      {...props}
      onCreated={(lineageId) =>
        router.push(protocolPath(lineageId, 'draft', { page: 'stages' }))
      }
    />
  );
}
