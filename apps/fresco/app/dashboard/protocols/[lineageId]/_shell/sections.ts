import type { FrescoPlace } from '~/lib/protocol-editing/viewModels';

export const sections = [
  'overview',
  'stages',
  'codebook',
  'resources',
  'languages',
  'summary',
  'details',
] as const satisfies readonly FrescoPlace['page'][];

export type Section = (typeof sections)[number];

export const sectionOf = ({ page }: FrescoPlace): Section => {
  switch (page) {
    case 'stage':
    case 'newStage':
      return 'stages';
    case 'translations':
      return 'languages';
    case 'overview':
    case 'stages':
    case 'codebook':
    case 'resources':
    case 'languages':
    case 'summary':
    case 'details':
    default:
      return page;
  }
};

type CurrentPlace = Readonly<{
  section: Section | null;
  /** The open stage, or null on any other page and for a new stage. */
  stageId: string | null;
  isStageOpen: boolean;
}>;

/** Reads `/dashboard/protocols/<lineage>/<source>/<section>/<stage>`. */
export const placeOf = (pathname: string): CurrentPlace => {
  const [page, stage] = pathname.split('/').slice(5);
  // The review is reached from Summary and has no link in the menu.
  const section =
    page === 'review'
      ? 'summary'
      : (sections.find((name) => name === page) ?? null);
  const isStageOpen = section === 'stages' && stage !== undefined;
  return {
    section,
    isStageOpen,
    stageId: isStageOpen && stage !== 'new' ? decodeURIComponent(stage) : null,
  };
};
