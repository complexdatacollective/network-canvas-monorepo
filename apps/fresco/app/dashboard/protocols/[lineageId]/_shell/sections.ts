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
  /** The page in the address, which is not always a section of the menu. */
  page: string | undefined;
  section: Section | null;
  /** The open stage, or null on any other page and for a new stage. */
  stageId: string | null;
  isStageOpen: boolean;
}>;

/** Pages without a link in the menu, with the page that leads to them. */
const parentSections: ReadonlyMap<string | undefined, Section> = new Map([
  ['compare', 'overview'],
  ['review', 'summary'],
]);

/** Reads `/dashboard/protocols/<lineage>/<source>/<section>/<stage>`. */
export const placeOf = (pathname: string): CurrentPlace => {
  const [page, stage] = pathname.split('/').slice(5);
  const section =
    parentSections.get(page) ?? sections.find((name) => name === page) ?? null;
  const isStageOpen = section === 'stages' && stage !== undefined;
  return {
    page,
    section,
    isStageOpen,
    stageId: isStageOpen && stage !== 'new' ? decodeURIComponent(stage) : null,
  };
};
