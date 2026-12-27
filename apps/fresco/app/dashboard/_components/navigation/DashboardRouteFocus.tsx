'use client';

import { usePathname } from 'next/navigation';

import RouteFocus from '@codaco/fresco-ui/navigation/RouteFocus';

export default function DashboardRouteFocus() {
  return <RouteFocus location={usePathname()} />;
}
