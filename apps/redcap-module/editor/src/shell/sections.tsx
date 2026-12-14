import type { ReactNode } from 'react';

import CodebookCanvas from './CodebookCanvas.tsx';
import PreviewCanvas from './PreviewCanvas.tsx';
import ResourcesCanvas from './ResourcesCanvas.tsx';
import SettingsCanvas from './SettingsCanvas.tsx';
import TranslationsCanvas from './TranslationsCanvas.tsx';

export type SectionEntry = Readonly<{
  id: 'settings' | 'codebook' | 'resources' | 'translations' | 'preview';
  label: string;
  place: 'beforeStages' | 'afterStages';
  render: (canvas: SectionCanvas) => ReactNode;
}>;

export type SectionCanvas = Readonly<{
  openStage(stageId: string): void;
  onUnsavedChange(unsaved: boolean): void;
}>;

export const SECTIONS: readonly SectionEntry[] = [
  {
    id: 'settings',
    label: 'Settings',
    place: 'beforeStages',
    render: ({ onUnsavedChange }) => (
      <SettingsCanvas onUnsavedChange={onUnsavedChange} />
    ),
  },
  {
    id: 'codebook',
    label: 'Codebook',
    place: 'afterStages',
    render: ({ openStage }) => <CodebookCanvas openStage={openStage} />,
  },
  {
    id: 'resources',
    label: 'Resources',
    place: 'afterStages',
    render: () => <ResourcesCanvas />,
  },
  {
    id: 'translations',
    label: 'Translations',
    place: 'afterStages',
    render: ({ onUnsavedChange }) => (
      <TranslationsCanvas onUnsavedChange={onUnsavedChange} />
    ),
  },
  {
    id: 'preview',
    label: 'Preview',
    place: 'afterStages',
    render: () => <PreviewCanvas />,
  },
];

export type SectionId = SectionEntry['id'];
